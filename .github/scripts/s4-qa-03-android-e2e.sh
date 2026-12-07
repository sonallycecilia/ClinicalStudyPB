#!/usr/bin/env bash
# S4-QA-03: E2E Mobile no emulador com Maestro, API e PostgreSQL reais.
# Uso: s4-qa-03-android-e2e.sh <apk> <pasta de evidências> <arquivo privado de credenciais>
# Requer: adb e maestro no PATH (ou nas variáveis ADB e MAESTRO), DATABASE_URL, emulador ligado,
# API acessível pelo emulador e a massa criada por s4-qa-03-fixture.mjs na pasta de evidências.
#
# Ordem: instala → fluxo 1 (único que limpa dados) → banco → visitas → force-stop com prova do fim
#        do processo → fluxo 2 sem limpar dados → visitas de novo → banco e API → logcat.
# Cada etapa tem resultado próprio. A falha das visitas (bloqueio B1) não interrompe a reabertura.
set -uo pipefail

apk="$1"
out="$2"
secret_file="$3"
package="com.anonymous.clinicalstudypb"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd "$script_dir/../.." && pwd)"
flows="$repo_root/.maestro/flows"
ADB="${ADB:-adb}"
MAESTRO="${MAESTRO:-maestro}"
mkdir -p "$out"
result="$out/e2e-resultado.txt"
: > "$result"
declare -a stages=()
failed=0

record() { echo "$1" | tee -a "$result"; }
stage() { # stage <nome> <APROVADO|REPROVADO|NÃO EXECUTADO> [detalhe]
  stages+=("$1: $2${3:+ ($3)}")
  [ "$2" = "APROVADO" ] || failed=1
  record "-- $1: $2${3:+ ($3)}"
}
field() { node -e "process.stdout.write(String(require(process.argv[1])[process.argv[2]] ?? ''))" "$out/massa.json" "$1"; }
secret() { grep "^$1=" "$secret_file" | head -n 1 | cut -d= -f2-; }

finish() {
  "$ADB" logcat -d -v threadtime > "$out/logcat.txt" 2>&1 || true
  "$ADB" logcat -d -b crash -v threadtime > "$out/logcat-crash.txt" 2>&1 || true
  "$ADB" exec-out screencap -p > "$out/tela-final.png" 2>/dev/null || true
  # Nenhum arquivo de texto das evidências pode levar a senha da conta de teste.
  if [ -n "${PASSWORD:-}" ]; then
    grep -rlF -- "$PASSWORD" "$out" 2>/dev/null | while read -r file; do
      PASSWORD="$PASSWORD" node -e "const fs=require('fs');const f=process.argv[1];fs.writeFileSync(f,fs.readFileSync(f,'utf8').split(process.env.PASSWORD).join('***'))" "$file"
    done
  fi
  record ""
  record "== Resumo por etapa"
  for line in "${stages[@]}"; do record "$line"; done
  if [ "$failed" = "0" ]; then record "RESULTADO: APROVADO"; exit 0; fi
  record "RESULTADO: REPROVADO"
  exit 1
}

EMAIL="$(secret S4QA03_EMAIL)"
PASSWORD="$(secret S4QA03_PASSWORD)"
if [ -z "$EMAIL" ] || [ -z "$PASSWORD" ]; then stage "Credenciais da massa" "REPROVADO" "ausentes"; finish; fi
STUDY_TITLE="$(field studyTitle)"
VISIT_NAME="$(field plannedVisitName)"
CONSENT_VERSION="$(field consentVersion)"

"$ADB" wait-for-device
for attempt in $(seq 1 90); do
  [ "$("$ADB" shell getprop sys.boot_completed | tr -d '\r')" = "1" ] && break
  sleep 2
done
# Logo depois de um boot do zero, o Android otimiza apps e o system_server fica sobrecarregado,
# o que abre diálogos "isn't responding". Espera a carga média de 1 minuto cair abaixo de 3.
for attempt in $(seq 1 60); do
  load="$("$ADB" shell cat /proc/loadavg | tr -d '\r' | cut -d' ' -f1)"
  awk -v l="$load" 'BEGIN { exit !(l < 3) }' && break
  sleep 5
done
record "Carga do emulador antes do teste (média de 1 min): ${load:-desconhecida}"
"$ADB" shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true
record "Dispositivo: $("$ADB" shell getprop ro.product.model | tr -d '\r') | Android $("$ADB" shell getprop ro.build.version.release | tr -d '\r') | API $("$ADB" shell getprop ro.build.version.sdk | tr -d '\r') | ABI $("$ADB" shell getprop ro.product.cpu.abi | tr -d '\r')"
record "Maestro: $("$MAESTRO" --version 2>/dev/null | tail -n 1 | tr -d '\r')"

# Instalação limpa do APK: permitida só antes do primeiro login.
"$ADB" uninstall "$package" > /dev/null 2>&1 || true
if ! "$ADB" install "$apk" > "$out/adb-install.txt" 2>&1; then
  stage "Instalação do APK" "REPROVADO" "$(tail -n 1 "$out/adb-install.txt" | tr -d '\r')"; finish
fi
stage "Instalação do APK" "APROVADO" "$(tail -n 1 "$out/adb-install.txt" | tr -d '\r')"
install_info() { "$ADB" shell dumpsys package "$package" | tr -d '\r' | grep -E "firstInstallTime|lastUpdateTime" | sed 's/^ *//' | tr '\n' ' '; }
installed_before="$(install_info)"
record "Pacote: $installed_before"
"$ADB" logcat -c || true

run_flow() { # run_flow <nome> <arquivo> [-e VAR=valor ...]
  local name="$1" flow="$2"; shift 2
  "$MAESTRO" test "$flow" --no-ansi --format JUNIT --output "$out/maestro-$name.xml" \
    --test-output-dir "$out/maestro-$name" --debug-output "$out/maestro-$name-debug" --flatten-debug-output "$@" \
    > "$out/maestro-$name.txt" 2>&1
}
flow_error() { grep -E "^\[Failed\]|Assertion is false|Element not found" "$out/maestro-$1.txt" | head -n 1 | tr -d '\r'; }

record "== Fluxo 1: abertura limpa, login, estudos, termo e aceite"
if ! run_flow 1-login-aceite "$flows/s4-qa-03-login-aceite.yaml" \
    -e EMAIL="$EMAIL" -e PASSWORD="$PASSWORD" -e STUDY_TITLE="$STUDY_TITLE" -e CONSENT_VERSION="$CONSENT_VERSION"; then
  stage "Fluxo 1 (login, estudos, termo e aceite)" "REPROVADO" "$(flow_error 1-login-aceite)"; finish
fi
stage "Fluxo 1 (login, estudos, termo e aceite)" "APROVADO"

if node "$script_dir/s4-qa-03-verify.mjs" apos-aceite "$out" > /dev/null; then
  stage "Banco depois do aceite" "APROVADO" "1 aceite, 1 sessão"
else
  stage "Banco depois do aceite" "REPROVADO" "ver verificacao-apos-aceite.txt"; finish
fi

record "== Visitas depois do aceite"
if run_flow 3-visitas-apos-aceite "$flows/s4-qa-03-visitas.yaml" \
    -e STUDY_TITLE="$STUDY_TITLE" -e VISIT_NAME="$VISIT_NAME" -e SHOT=07-visitas-apos-aceite; then
  stage "Visitas pela interface, depois do aceite" "APROVADO"
else
  stage "Visitas pela interface, depois do aceite" "REPROVADO" "$(flow_error 3-visitas-apos-aceite)"
fi

record "== Encerramento do app"
pid_before="$("$ADB" shell pidof "$package" | tr -d '\r')"
record "PID antes do encerramento: ${pid_before:-nenhum}"
"$ADB" shell am force-stop "$package"
for attempt in $(seq 1 10); do
  [ -z "$("$ADB" shell pidof "$package" | tr -d '\r')" ] && break
  sleep 1
done
pid_after_stop="$("$ADB" shell pidof "$package" | tr -d '\r')"
if [ -n "$pid_after_stop" ] || [ -z "$pid_before" ]; then
  stage "Encerramento do processo" "REPROVADO" "antes: ${pid_before:-nenhum}, depois: ${pid_after_stop:-nenhum}"; finish
fi
if [ "$(install_info)" != "$installed_before" ]; then stage "Encerramento do processo" "REPROVADO" "pacote reinstalado ou atualizado"; finish; fi
stage "Encerramento do processo" "APROVADO" "pid $pid_before encerrado por am force-stop; pacote não reinstalado; sem pm clear"

record "== Fluxo 2: reabertura sem limpar dados"
if run_flow 2-reabertura "$flows/s4-qa-03-reabertura.yaml" -e STUDY_TITLE="$STUDY_TITLE"; then
  pid_reopened="$("$ADB" shell pidof "$package" | tr -d '\r')"
  record "PID depois da reabertura: ${pid_reopened:-nenhum} (antes: $pid_before)"
  if [ -n "$pid_reopened" ] && [ "$pid_reopened" != "$pid_before" ]; then
    stage "Fluxo 2 (sessão restaurada e aceite mantido)" "APROVADO" "novo pid $pid_reopened"
  else
    stage "Fluxo 2 (sessão restaurada e aceite mantido)" "REPROVADO" "sem processo novo"
  fi
else
  stage "Fluxo 2 (sessão restaurada e aceite mantido)" "REPROVADO" "$(flow_error 2-reabertura)"
fi

record "== Visitas depois da reabertura"
if run_flow 5-visitas-apos-reabrir "$flows/s4-qa-03-visitas.yaml" \
    -e STUDY_TITLE="$STUDY_TITLE" -e VISIT_NAME="$VISIT_NAME" -e SHOT=10-visitas-apos-reabrir; then
  stage "Visitas pela interface, depois da reabertura" "APROVADO"
else
  stage "Visitas pela interface, depois da reabertura" "REPROVADO" "$(flow_error 5-visitas-apos-reabrir)"
fi

if node "$script_dir/s4-qa-03-verify.mjs" final "$out" "$secret_file" > /dev/null; then
  stage "Banco e API depois da reabertura" "APROVADO"
else
  stage "Banco e API depois da reabertura" "REPROVADO" "ver verificacao-final.txt"
fi

"$ADB" logcat -d -v threadtime > "$out/logcat.txt" 2>&1 || true
if grep -A2 "FATAL EXCEPTION" "$out/logcat.txt" | grep -q "Process: $package"; then
  stage "Logcat sem crash do app" "REPROVADO"
else
  stage "Logcat sem crash do app" "APROVADO"
fi
finish
