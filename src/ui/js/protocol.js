/* ── Protocol 2026-07-28 completeness (#111 MRTR, #112 Listen, #113 Tasks, #114 Console) ── */

function hasInputRequired(res) {
  var r = res && res.data && res.data.result;
  return !!(r && r.resultType === 'input_required' && Array.isArray(r.inputRequests));
}

function captureProtocolOutcome(origBody, res) {
  var r = res && res.data && res.data.result;
  if (!r) return;
  if (hasInputRequired(res)) {
    state.pendingInputRequest = { body: origBody, requests: r.inputRequests };
  }
  if (r.task && r.task.taskId) {
    state.tasks[r.task.taskId] = r.task;
  }
}

function continueWithInputResponses(responses) {
  var pending = state.pendingInputRequest;
  if (!pending) return Promise.resolve(null);
  var body = JSON.parse(JSON.stringify(pending.body));
  body.id = ++state.rpcId;
  body.params = body.params || {};
  body.params.inputResponses = responses || {};
  state.pendingInputRequest = null;
  return sendBody(body, 'mrtr');
}

function handleSseNotification(msg) {
  if (!msg || !msg.method) return;
  var p = msg.params || {};
  if (msg.method === 'notifications/progress' && p.progressToken !== undefined) {
    state.progress[String(p.progressToken)] = { progress: p.progress, total: p.total };
    return;
  }
  if (msg.method.indexOf('notifications/') === 0) {
    state.notifications.unshift({ method: msg.method, params: p, subscriptionId: p[MCP_META + 'subscriptionId'] || null });
    if (msg.method === 'notifications/tools/list_changed' && state.connected) {
      rpc('tools/list', {}, 'listen-refresh').then(function(d) {
        if (d && d.result && Array.isArray(d.result.tools)) { state.tools = d.result.tools; updateBadges(); }
      });
    }
  }
}

function startListen(types) {
  var list = types && types.length ? types : ['notifications/tools/list_changed'];
  return sendBody(buildBody('subscriptions/listen', { types: list }), 'listen');
}

function pollTask(taskId) {
  return rpc('tasks/get', { taskId: taskId }, 'tasks').then(function(d) {
    if (d && d.result) {
      var st = d.result.status || (d.result.task && d.result.task.status) || 'unknown';
      state.tasks[taskId] = { taskId: taskId, status: st, result: d.result.result || null };
    }
    return state.tasks[taskId] || d;
  });
}

function listResourceTemplates() {
  return rpc('resources/templates/list', {}, 'templates');
}

function completeArgument(ref, argument) {
  return rpc('completion/complete', { ref: ref, argument: argument }, 'completion');
}

function sendRawConsoleRequest(method, paramsText) {
  var m = String(method || '').trim();
  if (!m) return Promise.resolve({ error: { message: 'Method is required' } });
  var params = {};
  if (paramsText && String(paramsText).trim()) {
    try { params = JSON.parse(paramsText); } catch (e) { return Promise.resolve({ error: { message: 'Invalid JSON params: ' + e.message } }); }
  }
  return sendBody(buildBody(m, params), 'console').then(function(res) {
    state.consoleLast = { method: m, params: params, res: res };
    return res;
  });
}

function renderConsoleTab() {
  var tasks = Object.keys(state.tasks || {});
  var html = '<div class="console-panel">';
  html += '<div class="panel-section"><h3>Raw Request Console</h3>';
  html += '<input type="text" id="rawMethodInput" placeholder="method (e.g. ping)">';
  html += '<textarea id="rawParamsInput" rows="3" placeholder="{}"></textarea>';
  html += '<button class="btn btn-primary btn-sm" data-action="sendRawConsole">Send Raw</button></div>';
  html += '<div class="panel-section"><h3>Notifications (' + state.notifications.length + ') &amp; Tasks (' + tasks.length + ')</h3>';
  html += '<button class="btn btn-ghost btn-sm" data-action="listenToolsChanged">Listen tools/list_changed</button></div></div>';
  return html;
}
