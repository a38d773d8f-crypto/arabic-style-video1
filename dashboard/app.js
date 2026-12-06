var LABELS = { idle: "جاهز", running: "يعمل", done: "نجح", failed: "فشل", cancelled: "أُلغي", skipped: "تخطّى" };
var owner = location.hostname.split(".")[0];
var repo = location.pathname.split("/")[1];
var API = "https://api.github.com/repos/" + owner + "/" + repo + "/actions/";
var rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
var team = null;

function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function ago(iso) {
  var s = (new Date(iso) - Date.now()) / 1000;
  var a = Math.abs(s);
  if (a < 60) return rtf.format(Math.round(s), "second");
  if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}

async function getJSON(url) {
  var res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
  if (res.status === 403 || res.status === 429) throw new Error("تجاوزت حد الطلبات المؤقت، حاول بعد قليل");
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

function runState(r) {
  if (r.status !== "completed") return "running";
  if (r.conclusion === "success") return "done";
  if (r.conclusion === "cancelled" || r.conclusion === "skipped") return "cancelled";
  return "failed";
}

function stepState(s) {
  if (s.status === "in_progress") return "running";
  if (s.status !== "completed") return "idle";
  if (s.conclusion === "success") return "done";
  if (s.conclusion === "skipped") return "skipped";
  if (s.conclusion === "cancelled") return "cancelled";
  return "failed";
}

function badge(state) {
  return el("span", "badge " + state, LABELS[state] || LABELS.idle);
}

function employeeCard(e, info) {
  var c = el("section", "card");
  var top = el("div", "top");
  var state = e.source && info ? info.state : "idle";
  top.append(el("div", "num", String(e.stage)), el("div", "name", e.name), badge(state));
  c.append(top, el("div", "role", e.role), el("div", "file", e.script));
  if (!e.source) {
    c.append(el("div", "meta", "غير مربوط بعد"));
  } else if (info) {
    c.append(el("div", "meta", e.source.workflow + " ← " + e.source.step + " · " + ago(info.run.run_started_at || info.run.created_at)));
  } else {
    c.append(el("div", "meta", e.source.workflow + " ← " + e.source.step + " · لا يوجد تشغيل حديث"));
  }
  return c;
}

function runCard(r) {
  var a = el("a", "card run");
  if (typeof r.html_url === "string" && r.html_url.indexOf("https://github.com/") === 0) {
    a.href = r.html_url;
    a.target = "_blank";
    a.rel = "noopener";
  }
  var top = el("div", "top");
  top.append(el("div", "title", r.display_title || r.name), badge(runState(r)));
  a.append(top, el("div", "meta", r.name + " · " + r.head_branch + " · " + ago(r.run_started_at || r.created_at)));
  return a;
}

async function loadTeam() {
  var res = await fetch("../data/team.json", { cache: "no-store" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  team = await res.json();
  document.getElementById("title").textContent = "غرفة عمليات " + team.channel;
  document.getElementById("count").textContent = team.employees.length + " موظفين في خط الإنتاج";
}

async function loadStates(emps, runs) {
  var states = {};
  var names = [];
  emps.forEach(function (e) {
    if (e.source && names.indexOf(e.source.workflow) < 0) names.push(e.source.workflow);
  });
  await Promise.all(names.map(async function (wf) {
    var run = runs.find(function (r) { return r.name === wf; });
    if (!run) return;
    try {
      var data = await getJSON(API + "runs/" + run.id + "/jobs");
      (data.jobs || []).forEach(function (j) {
        (j.steps || []).forEach(function (s) {
          states[wf + "::" + s.name] = { state: stepState(s), run: run };
        });
      });
    } catch (err) { /* keep idle */ }
  }));
  return states;
}

async function refresh() {
  var list = document.getElementById("list");
  var runsBox = document.getElementById("runs");
  var banner = document.getElementById("banner");

  if (!team) {
    try { await loadTeam(); } catch (err) {
      list.replaceChildren(el("div", "error", "تعذّر تحميل data/team.json: " + err.message));
      return;
    }
  }
  var emps = team.employees.slice().sort(function (a, b) { return a.stage - b.stage; });

  var runs = [];
  var runsError = null;
  try { runs = (await getJSON(API + "runs?per_page=20")).workflow_runs || []; } catch (err) { runsError = err; }

  var states = runsError ? {} : await loadStates(emps, runs);
  list.replaceChildren.apply(list, emps.map(function (e) {
    return employeeCard(e, e.source ? states[e.source.workflow + "::" + e.source.step] : null);
  }));

  if (runsError) {
    banner.replaceChildren(el("div", "error", "تعذّر تحميل التشغيلات: " + runsError.message));
    return;
  }
  if (!runs.length) {
    banner.replaceChildren(el("div", "role", "لا توجد تشغيلات بعد."));
    runsBox.replaceChildren();
    return;
  }
  var last = runs[0];
  var top = el("div", "top");
  top.append(el("div", "name", "آخر تشغيل: " + (last.display_title || last.name)), badge(runState(last)));
  banner.replaceChildren(top, el("div", "meta", last.name + " · " + ago(last.run_started_at || last.created_at)));
  runsBox.replaceChildren.apply(runsBox, runs.slice(0, 10).map(runCard));
}

document.getElementById("refresh").addEventListener("click", refresh);
refresh();
setInterval(refresh, 300000);
