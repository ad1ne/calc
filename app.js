(() => {
  const expressionEl = document.getElementById("expression");
  const resultEl = document.getElementById("result");
  const historyList = document.getElementById("history-list");
  const angleToggle = document.getElementById("angle-toggle");
  const graphInput = document.getElementById("graph-input");
  const canvas = document.getElementById("graph-canvas");
  const graphRange = document.getElementById("graph-range");
  const ctx = canvas.getContext("2d");

  const state = {
    expr: "",
    justEvaluated: false,
    degrees: true,
    memory: 0,
    history: [],
    view: { xMin: -10, xMax: 10, yMin: -6, yMax: 6 },
  };

  function getFunctions(degrees) {
    return {
      sin: (x) => Math.sin(toRad(x, degrees)),
      cos: (x) => Math.cos(toRad(x, degrees)),
      tan: (x) => Math.tan(toRad(x, degrees)),
      ln: (x) => Math.log(x),
      log: (x) => Math.log10(x),
      sqrt: (x) => Math.sqrt(x),
      abs: (x) => Math.abs(x),
    };
  }

  function toRad(value, degrees = state.degrees) {
    return degrees ? (value * Math.PI) / 180 : value;
  }

  function setStatus(text, isError = false) {
    if (isError) expressionEl.textContent = text;
  }

  function pretty(expr) {
    return expr
      .replaceAll("*", "×")
      .replaceAll("/", "÷")
      .replaceAll("pi", "π")
      .replaceAll("sqrt", "√");
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return "Ошибка";
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e12 || abs < 1e-9)) return value.toExponential(8).replace(/\.?0+e/, "e");
    return Number(value.toPrecision(12)).toString();
  }

  function render() {
    expressionEl.textContent = state.expr ? pretty(state.expr) : "0";
    if (!state.expr) {
      resultEl.textContent = "0";
      return;
    }
    try {
      const value = evaluate(state.expr, 0);
      resultEl.textContent = formatNumber(value);
    } catch {
      resultEl.textContent = state.justEvaluated ? "Ошибка" : "…";
    }
  }

  function insert(token) {
    if (state.justEvaluated && /[0-9.(]|sin|cos|tan|ln|log|sqrt|pi|e/.test(token)) {
      state.expr = "";
    }
    if (state.justEvaluated && /[+\-*/^%]/.test(token) && resultEl.textContent !== "Ошибка") {
      state.expr = resultEl.textContent;
    }
    state.justEvaluated = false;
    if (token === "." && currentNumberHasDot()) return;
    state.expr += token;
    render();
  }

  function currentNumberHasDot() {
    const match = state.expr.match(/(\d+\.?\d*)$/);
    return Boolean(match && match[1].includes("."));
  }

  function clearAll() {
    state.expr = "";
    state.justEvaluated = false;
    render();
  }

  function backspace() {
    state.justEvaluated = false;
    if (/(sin\(|cos\(|tan\(|ln\(|log\(|sqrt\()$/i.test(state.expr)) {
      state.expr = state.expr.replace(/(sin\(|cos\(|tan\(|ln\(|log\(|sqrt\()$/i, "");
    } else if (/pi$/i.test(state.expr)) {
      state.expr = state.expr.replace(/pi$/i, "");
    } else {
      state.expr = state.expr.slice(0, -1);
    }
    render();
  }

  function toggleSign() {
    if (!state.expr) {
      state.expr = "-";
    } else if (state.expr.startsWith("-(") && state.expr.endsWith(")")) {
      state.expr = state.expr.slice(2, -1);
    } else {
      state.expr = `-(${state.expr})`;
    }
    state.justEvaluated = false;
    render();
  }

  function applyPercent() {
    try {
      const value = evaluate(state.expr || "0", 0) / 100;
      state.expr = formatNumber(value);
      state.justEvaluated = true;
      render();
    } catch (error) {
      fail(error);
    }
  }

  function equals() {
    try {
      const source = state.expr || "0";
      const value = evaluate(source, 0);
      const formatted = formatNumber(value);
      pushHistory(source, formatted);
      state.expr = formatted;
      state.justEvaluated = true;
      resultEl.textContent = formatted;
      expressionEl.textContent = pretty(source);
    } catch (error) {
      fail(error);
    }
  }

  function fail(error) {
    state.justEvaluated = true;
    resultEl.textContent = "Ошибка";
    setStatus(error.message || "Некорректное выражение", true);
  }

  function pushHistory(expr, value) {
    state.history.unshift({ expr, value });
    state.history = state.history.slice(0, 20);
    renderHistory();
  }

  function renderHistory() {
    if (!state.history.length) {
      historyList.innerHTML = '<li class="history-empty">Пока пусто</li>';
      return;
    }
    historyList.innerHTML = state.history
      .map(
        (item) => `<li>
          <div class="history-expr">${escapeHtml(pretty(item.expr))}</div>
          <div class="history-value">${escapeHtml(item.value)}</div>
        </li>`
      )
      .join("");
  }

  function escapeHtml(text) {
    return text.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));
  }

  function tokenize(input) {
    const source = input.replaceAll("π", "pi").replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-");
    const tokens = [];
    let i = 0;
    while (i < source.length) {
      const char = source[i];
      if (/\s/.test(char)) {
        i += 1;
        continue;
      }
      if (/[0-9.]/.test(char)) {
        let raw = "";
        while (i < source.length && /[0-9.]/.test(source[i])) raw += source[i++];
        if ((raw.match(/\./g) || []).length > 1) throw new Error("Лишняя точка в числе");
        tokens.push({ type: "number", value: Number(raw) });
        continue;
      }
      if (/[a-z]/i.test(char)) {
        let raw = "";
        while (i < source.length && /[a-z]/i.test(source[i])) raw += source[i++];
        const name = raw.toLowerCase();
        if (name === "x" || name === "pi" || name === "e") tokens.push({ type: "ident", value: name });
        else if (getFunctions(true)[name]) tokens.push({ type: "func", value: name });
        else throw new Error(`Неизвестное имя: ${raw}`);
        continue;
      }
      if ("+-*/^%()".includes(char)) {
        tokens.push({ type: "op", value: char });
        i += 1;
        continue;
      }
      throw new Error(`Непонятный символ: ${char}`);
    }
    return insertImplicitMultiplication(tokens);
  }

  function insertImplicitMultiplication(tokens) {
    const result = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const current = tokens[i];
      const prev = result[result.length - 1];
      if (prev && needsMultiply(prev, current)) result.push({ type: "op", value: "*" });
      result.push(current);
    }
    return result;
  }

  function needsMultiply(prev, current) {
    const prevValue = prev.type === "number" || prev.type === "ident" || (prev.type === "op" && prev.value === ")");
    const currentValue =
      current.type === "number" ||
      current.type === "ident" ||
      current.type === "func" ||
      (current.type === "op" && current.value === "(");
    return prevValue && currentValue;
  }

  function evaluate(input, xValue, degrees = state.degrees) {
    const tokens = tokenize(input);
    const functions = getFunctions(degrees);
    let index = 0;

    function peek() {
      return tokens[index];
    }

    function consume(value) {
      const token = tokens[index];
      if (!token || (value && token.value !== value)) throw new Error("Выражение оборвано");
      index += 1;
      return token;
    }

    function parseExpression() {
      let value = parseTerm();
      while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseTerm();
        value = op === "+" ? value + right : value - right;
      }
      return value;
    }

    function parseTerm() {
      let value = parsePower();
      while (peek() && peek().type === "op" && (peek().value === "*" || peek().value === "/" || peek().value === "%")) {
        const op = consume().value;
        const right = parsePower();
        if (op === "*") value *= right;
        else if (op === "%") value %= right;
        else {
          if (right === 0) throw new Error("Деление на ноль");
          value /= right;
        }
      }
      return value;
    }

    function parsePower() {
      const value = parseUnary();
      if (peek() && peek().type === "op" && peek().value === "^") {
        consume("^");
        return value ** parsePower();
      }
      return value;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && peek().value === "+") {
        consume("+");
        return parseUnary();
      }
      if (peek() && peek().type === "op" && peek().value === "-") {
        consume("-");
        return -parseUnary();
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const token = peek();
      if (!token) throw new Error("Не хватает числа");
      if (token.type === "number") {
        consume();
        return token.value;
      }
      if (token.type === "ident") {
        consume();
        if (token.value === "x") return xValue;
        if (token.value === "pi") return Math.PI;
        return Math.E;
      }
      if (token.type === "func") {
        consume();
        consume("(");
        const arg = parseExpression();
        consume(")");
        const result = functions[token.value](arg);
        if (!Number.isFinite(result)) throw new Error("Функция не определена");
        return result;
      }
      if (token.type === "op" && token.value === "(") {
        consume("(");
        const value = parseExpression();
        consume(")");
        return value;
      }
      throw new Error("Ожидалось число или скобка");
    }

    const value = parseExpression();
    if (index !== tokens.length) throw new Error("Лишние символы в выражении");
    if (!Number.isFinite(value)) throw new Error("Результат не определён");
    return value;
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(320, Math.floor(rect.width * ratio));
    canvas.height = Math.max(280, Math.floor(rect.height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawGraph();
  }

  function drawGraph() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const { xMin, xMax } = state.view;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#fbf7ee";
    ctx.fillRect(0, 0, width, height);

    const expr = graphInput.value.trim() || "0";
    const samples = [];
    let lastError = null;
    for (let px = 0; px <= width; px += 1) {
      const x = xMin + (px / width) * (xMax - xMin);
      try {
        const y = evaluate(expr, x, false);
        samples.push(Number.isFinite(y) && Math.abs(y) < 1e6 ? y : null);
      } catch (error) {
        lastError = error;
        samples.push(null);
      }
    }

    const finite = samples.filter((value) => value !== null);
    if (!finite.length) {
      graphRange.textContent = lastError?.message || "Не удалось построить график";
      return;
    }

    const sorted = [...finite].sort((a, b) => a - b);
    let yMin = percentile(sorted, 0.04);
    let yMax = percentile(sorted, 0.96);
    if (yMin === yMax) {
      yMin -= 1;
      yMax += 1;
    }
    const pad = (yMax - yMin) * 0.12;
    yMin -= pad;
    yMax += pad;
    if (yMin > 0) yMin = Math.min(0, yMin);
    if (yMax < 0) yMax = Math.max(0, yMax);
    state.view.yMin = yMin;
    state.view.yMax = yMax;

    const xToPx = (x) => ((x - xMin) / (xMax - xMin)) * width;
    const yToPx = (y) => height - ((y - yMin) / (yMax - yMin)) * height;

    ctx.strokeStyle = "rgba(70, 90, 120, 0.18)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#4d5548";
    ctx.font = "11px IBM Plex Mono, monospace";
    const xStep = niceStep(xMax - xMin);
    const yStep = niceStep(yMax - yMin);
    for (let x = Math.ceil(xMin / xStep) * xStep; x <= xMax + xStep / 2; x += xStep) {
      const px = xToPx(x);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
      if (Math.abs(x) > xStep / 10) ctx.fillText(formatTick(x), px + 4, yToPx(0) - 6);
    }
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax + yStep / 2; y += yStep) {
      const py = yToPx(y);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.stroke();
      if (Math.abs(y) > yStep / 10) ctx.fillText(formatTick(y), xToPx(0) + 6, py - 4);
    }

    ctx.strokeStyle = "#2c3328";
    ctx.beginPath();
    ctx.moveTo(0, yToPx(0));
    ctx.lineTo(width, yToPx(0));
    ctx.moveTo(xToPx(0), 0);
    ctx.lineTo(xToPx(0), height);
    ctx.stroke();

    ctx.strokeStyle = "#1f4e79";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    let drawing = false;
    let lastY = null;
    samples.forEach((y, px) => {
      if (y === null || y < yMin || y > yMax) {
        drawing = false;
        lastY = null;
        return;
      }
      const py = yToPx(y);
      if (!drawing || (lastY !== null && Math.abs(py - lastY) > height * 0.8)) {
        ctx.moveTo(px, py);
        drawing = true;
      } else {
        ctx.lineTo(px, py);
      }
      lastY = py;
    });
    ctx.stroke();
    graphRange.textContent = `x: ${formatNumber(xMin)} … ${formatNumber(xMax)} · RAD`;
  }

  function percentile(sorted, p) {
    const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
    return sorted[index];
  }

  function formatTick(value) {
    return Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)
      ? value.toExponential(0)
      : Number(value.toPrecision(4)).toString();
  }

  function niceStep(range) {
    const raw = range / 8;
    const power = 10 ** Math.floor(Math.log10(raw));
    const fraction = raw / power;
    if (fraction < 1.5) return power;
    if (fraction < 3) return 2 * power;
    if (fraction < 7) return 5 * power;
    return 10 * power;
  }

  function zoom(factor) {
    const { xMin, xMax, yMin, yMax } = state.view;
    const xMid = (xMin + xMax) / 2;
    const yMid = (yMin + yMax) / 2;
    const xHalf = ((xMax - xMin) / 2) * factor;
    const yHalf = ((yMax - yMin) / 2) * factor;
    state.view = {
      xMin: xMid - xHalf,
      xMax: xMid + xHalf,
      yMin: yMid - yHalf,
      yMax: yMid + yHalf,
    };
    drawGraph();
  }

  document.getElementById("keys").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.insert) insert(button.dataset.insert);
    if (button.dataset.action === "clear") clearAll();
    if (button.dataset.action === "backspace") backspace();
    if (button.dataset.action === "equals") equals();
    if (button.dataset.action === "sign") toggleSign();
    if (button.dataset.action === "percent") applyPercent();
  });

  document.querySelectorAll(".mode-btn").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".mode-btn").forEach((item) => {
        item.classList.toggle("is-active", item === button);
        item.setAttribute("aria-selected", String(item === button));
      });
      document.body.dataset.mode = button.dataset.mode;
      if (button.dataset.mode === "graph") resizeCanvas();
    });
  });

  angleToggle.addEventListener("click", () => {
    state.degrees = !state.degrees;
    angleToggle.textContent = state.degrees ? "DEG" : "RAD";
    angleToggle.classList.toggle("is-active", state.degrees);
    angleToggle.setAttribute("aria-pressed", String(state.degrees));
    render();
    drawGraph();
  });

  document.getElementById("memory-clear").addEventListener("click", () => {
    state.memory = 0;
  });
  document.getElementById("memory-recall").addEventListener("click", () => {
    insert(formatNumber(state.memory));
  });
  document.getElementById("memory-add").addEventListener("click", () => {
    try {
      state.memory += evaluate(state.expr || resultEl.textContent || "0", 0);
    } catch (error) {
      fail(error);
    }
  });
  document.getElementById("history-clear").addEventListener("click", () => {
    state.history = [];
    renderHistory();
  });
  document.getElementById("plot-btn").addEventListener("click", drawGraph);
  document.getElementById("zoom-in").addEventListener("click", () => zoom(0.7));
  document.getElementById("zoom-out").addEventListener("click", () => zoom(1.4));
  document.getElementById("zoom-reset").addEventListener("click", () => {
    state.view = { xMin: -10, xMax: 10, yMin: -6, yMax: 6 };
    drawGraph();
  });
  graphInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") drawGraph();
  });

  window.addEventListener("keydown", (event) => {
    if (event.target === graphInput) return;
    const { key } = event;
    if (/^[0-9.]$/.test(key)) insert(key);
    else if ("+-*/^()".includes(key)) insert(key);
    else if (key === "Enter" || key === "=") {
      event.preventDefault();
      equals();
    } else if (key === "Backspace") backspace();
    else if (key === "Escape") clearAll();
    else if (key === "%") applyPercent();
    else if (key.toLowerCase() === "x") insert("*");
  });

  window.addEventListener("resize", resizeCanvas);
  document.body.dataset.mode = window.innerWidth <= 960 ? "calc" : "graph";
  render();
  renderHistory();
  resizeCanvas();
})();
