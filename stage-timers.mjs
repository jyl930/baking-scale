export const stageActions = {
  ferment: ["발효", "발효 시작"],
  rest: ["휴지·벤치타임", "휴지 시작"],
  fold: ["폴딩 간격", "폴딩 간격 시작"],
  bake: ["굽기", "굽기 시작"],
  prep: ["준비", "타이머 시작"],
};

export function timerMinutes(raw) {
  const minutes = Number(raw);
  return minutes > 0 && Number.isSafeInteger(Math.round(minutes * 60000)) && Math.round(minutes * 60000) > 0
    ? minutes : null;
}

export function iphoneTimerURL(seconds) {
  return "shortcuts://run-shortcut?name=" + encodeURIComponent("베이킹 타이머")
    + "&input=text&text=" + encodeURIComponent(String(seconds));
}

export function timerReading(timer, now = Date.now()) {
  if (!timer) return null;
  if (timer.deadline === null) return { done: false, elapsed: true, seconds: Math.floor(Math.max(0, now - timer.startedAt) / 1000) };
  const seconds = Math.ceil(Math.max(0, timer.deadline - now) / 1000);
  return { done: seconds === 0, elapsed: false, seconds };
}

function timeText(seconds) {
  const minutes = Math.floor(seconds / 60);
  return String(minutes).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

export function createStageTimers(state, persist) {
  const widgets = [];
  let audio;
  let tick = 0;

  function unlockSound() {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      audio ??= new Audio();
      audio.resume().catch(() => {});
    } catch {
      // The completion message is still available when audio is blocked.
    }
  }

  function ring() {
    if (audio?.state !== "running") return;
    const start = audio.currentTime;
    [660, 830, 990].forEach((frequency, index) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const time = start + index * 0.22;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.1, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(time);
      oscillator.stop(time + 0.2);
    });
  }

  function refresh() {
    const now = Date.now();
    let changed = false;
    let webAlarmDue = false;
    let running = false;
    for (const settings of Object.values(state.settings)) {
      for (const timer of Object.values(settings.stageTimers ?? {})) {
        if (timerReading(timer, now).done) {
          if (!timer.finished) {
            timer.finished = true;
            changed = true;
            if (!timer.systemAlarm) webAlarmDue = true;
          }
        } else running = true;
      }
    }
    if (changed) persist();
    if (webAlarmDue) ring();
    for (const update of widgets) update(now);
    if (!running && tick) {
      clearInterval(tick);
      tick = 0;
    } else if (running && !tick) {
      tick = setInterval(refresh, 500);
    }
  }

  function attach(item, step, settings) {
    const action = stageActions[step.timerKind];
    if (!action && !step.temperature) return;
    const block = document.createElement("div");
    block.className = "stage-timing";
    const info = document.createElement("p");
    info.className = "field-help";
    const seconds = Math.round(step.minutes * 60);
    const duration = seconds < 60 ? seconds + "초"
      : seconds % 3600 === 0 ? seconds / 3600 + "시간" : step.minutes + "분";
    info.textContent = [step.temperature && "온도 " + step.temperature, step.minutes && duration].filter(Boolean).join(" · ");
    if (info.textContent) block.append(info);
    item.append(block);
    if (!action) return;

    const controls = document.createElement("div");
    controls.className = "timer-controls";
    const start = document.createElement("button");
    start.type = "button";
    start.className = "button neutral-button";
    start.textContent = action[1];
    const stop = document.createElement("button");
    stop.type = "button";
    stop.className = "button neutral-button";
    const clock = document.createElement("span");
    clock.className = "stage-clock";
    const status = document.createElement("span");
    status.className = "timer-status";
    status.setAttribute("role", "status");
    const minutes = document.createElement("input");
    minutes.type = "number";
    minutes.step = "any";
    minutes.inputMode = "decimal";
    minutes.placeholder = "알림 시간(분)";
    minutes.setAttribute("aria-label", action[0] + " 알림 시간(분)");
    minutes.addEventListener("input", () => minutes.setCustomValidity(""));
    const hint = document.createElement("p");
    hint.className = "field-help";
    hint.textContent = "시간을 비워 두면 경과 시간을 표시합니다.";
    controls.append(minutes, start, clock, stop);
    block.append(controls, hint, status);

    function update(now) {
      const timer = settings.stageTimers?.[step.id];
      const reading = timerReading(timer, now);
      start.hidden = Boolean(reading);
      minutes.hidden = hint.hidden = Boolean(step.minutes || reading);
      stop.hidden = clock.hidden = !reading;
      if (reading) {
        stop.textContent = reading.done ? "다시 설정" : timer.systemAlarm ? "표시 지우기" : "중지";
        clock.textContent = (reading.elapsed ? "경과 " : "남은 시간 ") + timeText(reading.seconds);
      }
      const message = reading?.done ? "시간이 됐어요. 상태를 확인하세요."
        : timer?.systemAlarm ? "시계에서 타이머가 시작됐는지 확인하세요. 중지는 시계에서 할 수 있어요." : "";
      if (status.textContent !== message) status.textContent = message;
    }

    start.addEventListener("click", () => {
      const duration = step.minutes ?? timerMinutes(minutes.value);
      if (!step.minutes && (minutes.validity.badInput || (minutes.value && !duration))) {
        minutes.setCustomValidity("0보다 큰 시간(분)을 입력하세요.");
        minutes.reportValidity();
        return;
      }
      const systemAlarm = Boolean(state.iphoneTimerEnabled && duration !== null);
      if (!systemAlarm) unlockSound();
      const seconds = systemAlarm ? Math.ceil(duration * 60) : null;
      const startedAt = Date.now();
      const milliseconds = systemAlarm ? seconds * 1000 : Math.round(duration * 60000);
      settings.stageTimers ??= {};
      settings.stageTimers[step.id] = {
        startedAt,
        deadline: duration === null ? null : startedAt + milliseconds,
        systemAlarm,
      };
      persist();
      refresh();
      stop.focus();
      if (systemAlarm) window.location.href = iphoneTimerURL(seconds);
    });
    stop.addEventListener("click", () => {
      delete settings.stageTimers[step.id];
      persist();
      refresh();
      start.focus();
    });
    widgets.push(update);
  }

  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
  return { attach, refresh, clearWidgets: () => { widgets.length = 0; } };
}
