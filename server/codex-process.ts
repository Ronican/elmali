import { spawn } from 'node:child_process';
import { CodexTransport, type RpcMessage } from './codex-transport.ts';

export const disabledFeatures = [
  'hooks', 'codex_hooks', 'plugin_hooks', 'plugins', 'apps', 'connectors', 'shell_tool',
  'unified_exec', 'shell_snapshot', 'shell_snapshot_v2', 'multi_agent', 'collab',
  'browser_use', 'computer_use', 'image_generation', 'js_repl', 'code_mode', 'code_mode_host',
  'memories', 'memory_tool', 'external_agent_memory_import', 'skill_mcp_dependency_install',
  'tool_suggest', 'recommended_plugins', 'remote_plugin', 'in_app_browser', 'web_search',
  'web_search_request', 'web_search_cached', 'standalone_web_search', 'search_tool',
  'request_permissions_tool', 'guardian_approval', 'workspace_dependencies',
];

export function isolationArgs(disabledServers: string[] = []): string[] {
  if (disabledServers.some((name) => !/^[a-zA-Z0-9_-]+$/.test(name))) throw new Error('Cannot safely mask MCP server name');
  const config = [
    'model_provider="openai"', 'forced_login_method="chatgpt"',
    'openai_base_url="https://chatgpt.com/backend-api/codex"', 'chatgpt_base_url="https://chatgpt.com/backend-api/"',
    'approval_policy="on-request"', 'approvals_reviewer="user"', 'sandbox_mode="read-only"',
    'notify=[]', 'web_search="disabled"', 'skills.include_instructions=false',
    'features.skip_host_skill_discovery=true', 'allow_login_shell=false',
    'shell_environment_policy.inherit="none"', 'shell_environment_policy.include_only=[]',
    'mcp_servers={}', ...disabledFeatures.map((name) => `features.${name}=false`),
    ...disabledServers.map((name) => `mcp_servers.${name}.enabled=false`),
  ];
  return ['app-server', '--listen', 'stdio://', ...config.flatMap((value) => ['-c', value])];
}

export function spawnCodex(options: { workspaceDir: string; codexCommand?: string; requestTimeoutMs?: number },
  onMessage: (message: RpcMessage) => void, onExit: () => void, disabledServers: string[] = []) {
  // Preserve official auth location, never inherit API keys, arbitrary tool env or tokens.
  const env: NodeJS.ProcessEnv = {};
  for (const key of ['PATH', 'HOME', 'CODEX_HOME', 'TMPDIR', 'LANG', 'SSL_CERT_FILE', 'SSL_CERT_DIR']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const child = spawn(options.codexCommand ?? 'codex', isolationArgs(disabledServers), {
    cwd: options.workspaceDir, env, stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32',
  });
  const rpc = new CodexTransport((data) => { child.stdin.write(data); }, onMessage,
    options.requestTimeoutMs, () => { void close(); });
  child.stdout.on('data', (chunk: Buffer) => rpc.receive(chunk));
  // Drain diagnostic output without retaining potential paths/account/provider secrets.
  child.stderr.resume();
  child.stdin.on('error', () => { rpc.close(); void close(); });
  child.on('error', () => { rpc.close(); onExit(); });
  child.on('exit', () => { rpc.close(); signal('SIGKILL'); onExit(); });
  let closing: Promise<void> | undefined;
  function signal(signal: NodeJS.Signals) {
    if (!child.pid) return;
    try {
      if (process.platform === 'win32') child.kill(signal);
      else process.kill(-child.pid, signal);
    } catch { /* Owned process group already exited. */ }
  }
  function close(): Promise<void> {
    if (closing) return closing;
    rpc.close();
    closing = new Promise((resolve) => {
      signal('SIGTERM');
      const timer = setTimeout(() => { signal('SIGKILL'); resolve(); }, 1000);
      child.once('close', () => { clearTimeout(timer); signal('SIGKILL'); resolve(); });
      if (child.exitCode !== null || child.signalCode !== null) { clearTimeout(timer); resolve(); }
    });
    return closing;
  }
  return { rpc, close, pid: child.pid };
}
