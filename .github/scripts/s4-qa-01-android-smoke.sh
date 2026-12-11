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
  if [ "$1" = "REPROVADO" ]; then
    if [ -s "$out/uiautomator.txt" ]; then
      echo 'Últimas mensagens do uiautomator:'
      tail -n 12 "$out/uiautomator.txt"
    fi
    echo 'Janela em foco:'
    adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' || true
    echo 'Log do processo Android/React Native:'
    grep -E ' E (AndroidRuntime|ReactNative|ReactNativeJS)' "$out/logcat.txt" | tail -n 40 || true
  fi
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

if [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" != "1" ]; then
  record "Falha: o Android não concluiu o boot."
  finish "REPROVADO"
fi
adb shell svc power stayon true
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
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

# ANR do launcher do emulador (Pixel Launcher) pode abrir um diálogo do sistema que
# toma o foco do aplicativo. Só esse caso é tratado, e uma única vez: o ANR precisa
# estar confirmado pelo título da janela em foco, pelo logcat e pelo botão do
# diálogo na árvore do uiautomator. ANR do próprio aplicativo continua reprovando.
launcher_package="com.google.android.apps.nexuslauncher"
launcher_anr_dismissed=""
launcher_anr_unconfirmed_logged=""

focused_window() {
  adb shell dumpsys window 2>/dev/null | tr -d '\r' | grep -m1 'mCurrentFocus' | sed 's/^ *//' || true
}

handle_anr_dialog() {
  local focus tap
  focus=$(focused_window)
  case "$focus" in
    *"Application Not Responding: $package}"*)
      record "Janela em foco: $focus"
      adb logcat -d -v threadtime 2>/dev/null | grep -A8 "ANR in $package" | head -n 30 | tee -a "$result" || true
      record "Falha: ANR do próprio aplicativo ($package)."
      finish "REPROVADO"
      ;;
    *"Application Not Responding: $launcher_package}"*) ;;
    *) return 0 ;;
  esac

  if [ -n "$launcher_anr_dismissed" ]; then
    record "Janela em foco: $focus"
    record "Falha: o diálogo de ANR de $launcher_package voltou após ser dispensado uma vez."
    finish "REPROVADO"
  fi

  adb logcat -d -v threadtime > "$out/logcat-anr-launcher.txt" 2>&1 || true
  tap=$(python3 - "$out/ui.xml" <<'PY'
import re
import sys
from xml.etree import ElementTree

try:
    root = ElementTree.parse(sys.argv[1])
except ElementTree.ParseError:
    sys.exit(1)

# Prefere "Fechar app"; "Aguardar" só se o primeiro não existir.
for button in ('android:id/aerr_close', 'android:id/aerr_wait'):
    for node in root.iter('node'):
        if node.get('package') == 'android' and node.get('resource-id') == button:
            m = re.fullmatch(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', node.get('bounds', ''))
            if m:
                x1, y1, x2, y2 = map(int, m.groups())
                print(button, (x1 + x2) // 2, (y1 + y2) // 2)
                sys.exit(0)
sys.exit(1)
PY
  ) || tap=""

  if ! grep -q "ANR in $launcher_package" "$out/logcat-anr-launcher.txt" || [ -z "$tap" ]; then
    if [ -z "$launcher_anr_unconfirmed_logged" ]; then
      launcher_anr_unconfirmed_logged="sim"
      record "Aviso: janela de ANR de $launcher_package em foco, mas sem confirmação no logcat e na árvore de UI; o diálogo não foi dispensado."
    fi
    return 0
  fi

  cp "$out/ui.xml" "$out/anr-launcher-ui.xml"
  adb exec-out screencap -p > "$out/anr-launcher.png" 2>/dev/null || true
  record "ANR confirmado de $launcher_package com o aplicativo aberto. Janela em foco: $focus"
  grep -A8 "ANR in $launcher_package" "$out/logcat-anr-launcher.txt" | head -n 20 | tee -a "$result" || true
  set -- $tap
  record "Dispensando o diálogo uma única vez: toque em $1 ($2,$3). Evidências: anr-launcher-ui.xml, anr-launcher.png, logcat-anr-launcher.txt."
  launcher_anr_dismissed="sim"
  adb shell input tap "$2" "$3"

  local waited=0
  while [ "$waited" -lt 15 ]; do
    sleep 1
    waited=$((waited + 1))
    focus=$(focused_window)
    case "$focus" in
      *" $package/"*)
        record "Foco recuperado pelo aplicativo após ${waited} s: $focus"
        return 0
        ;;
    esac
  done
  record "Janela em foco: $focus"
  record "Falha: $package não recuperou o foco após dispensar o diálogo de ANR do launcher."
  finish "REPROVADO"
}

rendered=""
ui_dump="/sdcard/s4-qa-01-ui.xml"
: > "$out/uiautomator.txt"
started=$SECONDS
while [ "$((SECONDS - started))" -lt 90 ]; do
  if [ -z "$(adb shell pidof "$package" | tr -d '\r')" ]; then
    record "Falha: o processo encerrou durante a inicialização."
    finish "REPROVADO"
  fi
  # O dump tem custo variável. Só leia a árvore desta tentativa se ela foi produzida.
  if adb shell rm -f "$ui_dump" &&
    timeout 15s adb shell uiautomator dump "$ui_dump" >> "$out/uiautomator.txt" 2>&1 &&
    adb shell cat "$ui_dump" > "$out/ui-atual.xml" 2>> "$out/uiautomator.txt" &&
    [ -s "$out/ui-atual.xml" ]; then
    mv "$out/ui-atual.xml" "$out/ui.xml"
    if python3 - "$out/ui.xml" "$package" "$expected_text" <<'PY'
import sys
from xml.etree import ElementTree

path, package, expected = sys.argv[1:]
try:
    root = ElementTree.parse(path)
except ElementTree.ParseError:
    sys.exit(1)

found = any(
    node.get('package') == package
    and any(' '.join(node.get(attr, '').split()) == expected for attr in ('text', 'content-desc'))
    for node in root.iter('node')
)
sys.exit(0 if found else 1)
PY
    then
      rendered="sim"
      record "Tela de login renderizada (\"$expected_text\") após $((SECONDS - started)) s."
      break
    fi
    # Texto ausente: verifique se um diálogo de ANR tomou o foco do aplicativo.
    handle_anr_dialog
  fi
  sleep 2
done
if [ -z "$rendered" ]; then
  record "Falha: o texto \"$expected_text\" não apareceu na árvore do aplicativo após $((SECONDS - started)) s."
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
