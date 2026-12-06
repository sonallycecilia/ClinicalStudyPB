#!/usr/bin/env bash
# S4-QA-01: smoke test de inicialização do APK no emulador Android.
# Uso: s4-qa-01-android-smoke.sh <apk> <pacote> <pasta de evidências>
# Aprova somente se o APK instala, o processo sobe, a tela de login é renderizada
# pelo bundle JavaScript e o processo continua vivo, sem crash no logcat.
set -uo pipefail

apk="$1"
package="$2"
out="$3"
expected_text="Bem-vindo de volta"
mkdir -p "$out"
result="$out/smoke-resultado.txt"
: > "$result"

record() { echo "$1" | tee -a "$result"; }
finish() {
  adb logcat -d -v threadtime > "$out/logcat.txt" 2>&1 || true
  adb logcat -d -b crash -v threadtime > "$out/logcat-crash.txt" 2>&1 || true
  adb exec-out screencap -p > "$out/tela.png" 2>/dev/null || true
  adb shell dumpsys activity activities > "$out/dumpsys-activities.txt" 2>&1 || true
  record "RESULTADO: $1"
  [ "$1" = "APROVADO" ] && exit 0 || exit 1
}

adb wait-for-device
record "Dispositivo: $(adb shell getprop ro.product.model | tr -d '\r') | Android $(adb shell getprop ro.build.version.release | tr -d '\r') | API $(adb shell getprop ro.build.version.sdk | tr -d '\r') | ABI $(adb shell getprop ro.product.cpu.abi | tr -d '\r')"
for attempt in $(seq 1 60); do
  [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ] && break
  sleep 2
done
record "Boot concluído: $(adb shell getprop sys.boot_completed | tr -d '\r')"

adb logcat -c || true

if ! adb install -r "$apk" > "$out/adb-install.txt" 2>&1; then
  cat "$out/adb-install.txt"
  record "Falha: o APK não foi instalado."
  finish "REPROVADO"
fi
record "Instalação: $(tail -n 1 "$out/adb-install.txt" | tr -d '\r')"
if ! adb shell pm list packages | tr -d '\r' | grep -qx "package:$package"; then
  record "Falha: pacote $package não aparece em pm list packages."
  finish "REPROVADO"
fi

component=$(adb shell cmd package resolve-activity --brief "$package" | tr -d '\r' | tail -n 1)
record "Activity de entrada: $component"
adb shell am start -W -n "$component" > "$out/am-start.txt" 2>&1
cat "$out/am-start.txt"
if ! grep -q 'Status: ok' "$out/am-start.txt"; then
  record "Falha: am start não retornou Status: ok."
  finish "REPROVADO"
fi
record "Tempo de abertura (am start -W): $(grep -E 'TotalTime' "$out/am-start.txt" | tr -d '\r')"

rendered=""
for attempt in $(seq 1 45); do
  if [ -z "$(adb shell pidof "$package" | tr -d '\r')" ]; then
    record "Falha: o processo encerrou durante a inicialização (tentativa $attempt)."
    finish "REPROVADO"
  fi
  adb shell uiautomator dump /sdcard/s4-qa-01-ui.xml > /dev/null 2>&1 || true
  adb shell cat /sdcard/s4-qa-01-ui.xml > "$out/ui.xml" 2>/dev/null || true
  if grep -q "$expected_text" "$out/ui.xml"; then
    rendered="sim"
    record "Tela de login renderizada (\"$expected_text\") após cerca de $((attempt * 2)) s."
    break
  fi
  sleep 2
done
if [ -z "$rendered" ]; then
  record "Falha: o texto \"$expected_text\" não apareceu na árvore de interface em 90 s."
  finish "REPROVADO"
fi

sleep 10
pid=$(adb shell pidof "$package" | tr -d '\r')
if [ -z "$pid" ]; then
  record "Falha: o processo não está ativo 10 s depois da tela de login."
  finish "REPROVADO"
fi
record "Processo ativo 10 s após a renderização (PID $pid)."

adb logcat -d -v threadtime > "$out/logcat.txt" 2>&1 || true
if grep -A2 "FATAL EXCEPTION" "$out/logcat.txt" | grep -q "Process: $package" || grep -q "ANR in $package" "$out/logcat.txt"; then
  grep -n -A8 -E "FATAL EXCEPTION|ANR in $package" "$out/logcat.txt" | head -n 60 | tee -a "$result"
  record "Falha: crash ou ANR registrado no logcat."
  finish "REPROVADO"
fi
grep -E "ReactNativeJS" "$out/logcat.txt" > "$out/logcat-reactnativejs.txt" || true
if grep -qiE "ReactNativeJS.*(Unhandled|TypeError|ReferenceError|Invariant Violation)" "$out/logcat.txt"; then
  record "Falha: erro JavaScript registrado em ReactNativeJS."
  finish "REPROVADO"
fi
record "Logcat sem FATAL EXCEPTION, ANR ou erro JavaScript não tratado."
finish "APROVADO"
