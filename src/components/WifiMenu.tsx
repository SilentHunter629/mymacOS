import React, { useCallback, useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  hideCurrentWindow,
  isTauriRuntime,
  runSystemAction,
  wifiConnectNetwork,
  wifiDisconnectNetwork,
  wifiForgetNetwork,
  WifiNetwork,
  wifiScanNetworks,
  wifiSetAutoConnect,
  WifiStatus,
} from '../lib/tauriBridge';

interface WifiMenuProps {
  onClose?: () => void;
}

const SignalIcon: React.FC<{ percent: number; active?: boolean }> = ({
  percent,
  active = false,
}) => {
  const high = percent >= 70;
  const med = percent >= 40;
  const low = percent > 0;
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      className={active ? 'text-white' : ''}
    >
      <path
        d="M2.8 9.2a15.5 15.5 0 0 1 18.4 0"
        opacity={high ? 0.98 : 0.24}
      />
      <path
        d="M6.2 13.1a10.2 10.2 0 0 1 11.6 0"
        opacity={med ? 0.98 : 0.24}
      />
      <path
        d="M9.6 16.9a4.8 4.8 0 0 1 4.8 0"
        opacity={low ? 0.98 : 0.24}
      />
      <circle cx="12" cy="20.2" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
};

export const WifiMenu: React.FC<WifiMenuProps> = ({ onClose }) => {
  const [status, setStatus] = useState<WifiStatus | null>(null);
  const [scanning, setScanning] = useState(true);
  const [busySsid, setBusySsid] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  // Selected network inline drawer state
  const [selectedSsid, setSelectedSsid] = useState<string | null>(null);
  const [editingPassword, setEditingPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [autoConnect, setAutoConnect] = useState(true);

  // Join hidden / other network drawer
  const [showOtherForm, setShowOtherForm] = useState(false);
  const [otherSsid, setOtherSsid] = useState('');
  const [otherPassword, setOtherPassword] = useState('');
  const [otherShowPassword, setOtherShowPassword] = useState(false);
  const [otherAutoConnect, setOtherAutoConnect] = useState(true);

  // Feedback message
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const closeMenu = useCallback(() => {
    if (onClose) onClose();
    else void hideCurrentWindow();
  }, [onClose]);

  const refresh = useCallback(async () => {
    setScanning(true);
    try {
      const data = await wifiScanNetworks();
      setStatus(data);
    } catch {
      // Ignore transient scan failures
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener('focus', onFocus);

    let unlisten: (() => void) | null = null;
    if (isTauriRuntime()) {
      listen('wifi-menu-open', () => {
        setNotice(null);
        void refresh();
      })
        .then((fn) => {
          unlisten = fn;
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('focus', onFocus);
      if (unlisten) unlisten();
    };
  }, [refresh]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedSsid) {
          setSelectedSsid(null);
          setPassword('');
          setEditingPassword(false);
        } else if (showOtherForm) {
          setShowOtherForm(false);
        } else {
          closeMenu();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSsid, showOtherForm, closeMenu]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const handleSelectNetwork = (net: WifiNetwork) => {
    setNotice(null);
    setShowOtherForm(false);
    if (selectedSsid === net.ssid) {
      setSelectedSsid(null);
      setPassword('');
      setEditingPassword(false);
      setShowPassword(false);
      return;
    }
    setSelectedSsid(net.ssid);
    setPassword('');
    setShowPassword(false);
    setEditingPassword(!net.saved && net.secured);
    setAutoConnect(net.saved ? net.auto_connect : true);
  };

  const handleConnect = async (net: WifiNetwork) => {
    const needsPassword = net.secured && (!net.saved || editingPassword);
    if (needsPassword && password.length === 0) {
      setNotice({ ok: false, text: 'Enter the Wi-Fi password to connect.' });
      return;
    }
    setBusySsid(net.ssid);
    setNotice(null);
    try {
      const res = await wifiConnectNetwork(
        net.ssid,
        needsPassword ? password : null,
        net.auth,
        autoConnect
      );
      setNotice({ ok: res.ok, text: res.message });
      if (res.ok) {
        setPassword('');
        setEditingPassword(false);
        setSelectedSsid(null);
        await refresh();
      }
    } finally {
      setBusySsid(null);
    }
  };

  const handleConnectOther = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSsid = otherSsid.trim();
    if (!cleanSsid) {
      setNotice({ ok: false, text: 'Enter a Wi-Fi network name (SSID).' });
      return;
    }
    setBusySsid(cleanSsid);
    setNotice(null);
    try {
      const hasPw = otherPassword.length > 0;
      const res = await wifiConnectNetwork(
        cleanSsid,
        hasPw ? otherPassword : null,
        hasPw ? 'WPA2-Personal' : 'Open',
        otherAutoConnect
      );
      setNotice({ ok: res.ok, text: res.message });
      if (res.ok) {
        setOtherSsid('');
        setOtherPassword('');
        setShowOtherForm(false);
        await refresh();
      }
    } finally {
      setBusySsid(null);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setNotice(null);
    try {
      const res = await wifiDisconnectNetwork();
      setNotice({ ok: res.ok, text: res.message });
      await refresh();
    } finally {
      setDisconnecting(false);
    }
  };

  const handleForget = async (ssid: string) => {
    setBusySsid(ssid);
    setNotice(null);
    try {
      const res = await wifiForgetNetwork(ssid);
      setNotice({ ok: res.ok, text: res.message });
      if (selectedSsid === ssid) {
        setSelectedSsid(null);
        setPassword('');
        setEditingPassword(false);
      }
      await refresh();
    } finally {
      setBusySsid(null);
    }
  };

  const handleToggleAutoConnect = async (ssid: string, nextValue: boolean) => {
    setBusySsid(ssid);
    setNotice(null);
    try {
      const res = await wifiSetAutoConnect(ssid, nextValue);
      setNotice({ ok: res.ok, text: res.message });
      if (selectedSsid === ssid) {
        setAutoConnect(nextValue);
      }
      await refresh();
    } finally {
      setBusySsid(null);
    }
  };

  const connectedNet = status?.networks.find((n) => n.connected) ?? null;
  const knownNetworks =
    status?.networks.filter((n) => !n.connected && n.saved) ?? [];
  const otherNetworks =
    status?.networks.filter((n) => !n.connected && !n.saved) ?? [];

  const renderNetworkRow = (net: WifiNetwork) => {
    const isExpanded = selectedSsid === net.ssid;
    const isBusy = busySsid === net.ssid;
    const showPwInput = net.secured && (!net.saved || editingPassword);

    return (
      <div
        key={net.ssid}
        className={`rounded-[10px] transition-colors ${
          isExpanded ? 'solid-panel-card p-2' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelectNetwork(net)}
          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[9px] text-left transition-colors cursor-pointer ${
            isExpanded
              ? 'bg-white/6'
              : 'hover:bg-white/10'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-full solid-panel-pill flex items-center justify-center shrink-0"
              title={`Signal strength: ${net.signal_percent}%`}
            >
              <SignalIcon percent={net.signal_percent} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[12.5px] font-medium truncate">
                  {net.ssid}
                </span>
                {net.saved && (
                  <span className="text-[9.5px] font-semibold px-1.5 py-0.25 rounded-full bg-[#0a84ff]/20 text-sky-300 shrink-0">
                    Saved
                  </span>
                )}
              </div>
              <div className="text-[10.5px] opacity-60 truncate">
                {net.signal_percent}%{net.band ? ` · ${net.band}` : ''}
                {net.saved && net.auto_connect ? ' · Auto-join' : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 opacity-75">
            {net.secured && <Lock className="w-3 h-3" />}
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            )}
          </div>
        </button>

        {isExpanded && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleConnect(net);
            }}
            className="mt-2 pt-2 border-t border-white/10 space-y-2 px-0.5"
          >
            {showPwInput && (
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Wi-Fi password"
                  autoFocus
                  className="w-full pl-2.5 pr-8 py-1.5 rounded-[8px] bg-black/25 border border-white/15 text-[12px] outline-none focus:border-[#0a84ff] placeholder:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 opacity-65 hover:opacity-100 cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}

            <label className="flex items-center gap-2 text-[11.5px] opacity-85 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoConnect}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoConnect(next);
                  if (net.saved && !editingPassword) {
                    void handleToggleAutoConnect(net.ssid, next);
                  }
                }}
                className="accent-[#0a84ff] rounded cursor-pointer"
              />
              <span>
                {net.saved && !editingPassword
                  ? 'Connect automatically'
                  : 'Save & connect automatically'}
              </span>
            </label>

            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <div className="flex items-center gap-1">
                {net.saved && (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleForget(net.ssid)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer disabled:opacity-50"
                      title="Forget saved network"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Forget</span>
                    </button>
                    {net.secured && !editingPassword && (
                      <button
                        type="button"
                        onClick={() => setEditingPassword(true)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] opacity-75 hover:opacity-100 hover:bg-white/10 transition-colors cursor-pointer"
                        title="Enter a new Wi-Fi password"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Password</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSsid(null);
                    setPassword('');
                    setEditingPassword(false);
                  }}
                  className="px-2.5 py-1 rounded-[7px] text-[11.5px] solid-panel-pill cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBusy || (showPwInput && password.length === 0)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[7px] text-[11.5px] font-semibold bg-[#0a84ff] hover:bg-[#0071e3] text-white transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{net.saved && !editingPassword ? 'Connect' : 'Join'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    );
  };

  return (
    <div className="w-full h-full p-1.5 select-none">
      <div className="w-full h-full rounded-[16px] p-3 solid-panel-surface animate-glass-reveal flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold leading-tight">Wi-Fi</div>
            <div className="text-[11px] opacity-60 truncate">
              {status?.connected
                ? `Connected · ${status.current_ssid}`
                : scanning
                  ? 'Scanning nearby networks...'
                  : 'Not Connected'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={scanning}
            className="w-7 h-7 rounded-full solid-panel-pill flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
            title="Refresh Wi-Fi networks"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Status Feedback Banner */}
        {notice && (
          <div
            className={`mt-2 px-2.5 py-1.5 rounded-[9px] text-[11.5px] leading-snug shrink-0 ${
              notice.ok
                ? 'bg-emerald-500/18 text-emerald-300 border border-emerald-400/25'
                : 'bg-rose-500/18 text-rose-300 border border-rose-400/25'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Current Connection Card */}
        <div className="mt-2.5 shrink-0">
          {status?.connected && status.current_ssid ? (
            <div className="rounded-[12px] p-2.5 solid-panel-card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#0a84ff] text-white flex items-center justify-center shrink-0">
                    <SignalIcon percent={status.signal_percent || 90} active />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold truncate">
                        {status.current_ssid}
                      </span>
                      <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    </div>
                    <div className="text-[11px] opacity-65 truncate">
                      Connected
                      {status.signal_percent > 0 ? ` · ${status.signal_percent}%` : ''}
                      {status.band ? ` · ${status.band}` : ''}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={disconnecting}
                  onClick={() => void handleDisconnect()}
                  className="px-2.5 py-1 rounded-[8px] text-[11.5px] font-medium solid-panel-pill hover:bg-rose-500/20 hover:text-rose-300 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {disconnecting ? 'Stopping...' : 'Disconnect'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-[11.5px]">
                <label className="flex items-center gap-2 cursor-pointer opacity-85 hover:opacity-100">
                  <input
                    type="checkbox"
                    checked={Boolean(status.auto_connect)}
                    disabled={busySsid === status.current_ssid}
                    onChange={(e) =>
                      void handleToggleAutoConnect(status.current_ssid, e.target.checked)
                    }
                    className="accent-[#0a84ff] cursor-pointer"
                  />
                  <span>Connect automatically</span>
                </label>

                {connectedNet?.saved && (
                  <button
                    type="button"
                    disabled={busySsid === status.current_ssid}
                    onClick={() => void handleForget(status.current_ssid)}
                    className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Forget</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-[12px] p-2.5 solid-panel-card flex items-center gap-2.5 opacity-80">
              <div className="w-8 h-8 rounded-full solid-panel-pill flex items-center justify-center shrink-0">
                <WifiOff className="w-4 h-4 opacity-75" />
              </div>
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium">Not Connected</div>
                <div className="text-[11px] opacity-60">
                  Select a Wi-Fi network below to join
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Networks List */}
        <div className="mt-2.5 flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2.5">
          {knownNetworks.length > 0 && (
            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-wider opacity-55 px-1.5 mb-1">
                Known Networks
              </div>
              <div className="space-y-0.5">{knownNetworks.map(renderNetworkRow)}</div>
            </div>
          )}

          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-wider opacity-55 px-1.5 mb-1">
              {knownNetworks.length > 0 ? 'Other Networks' : 'Available Networks'}
            </div>
            {otherNetworks.length === 0 && knownNetworks.length === 0 ? (
              <div className="px-2 py-4 text-center text-[11.5px] opacity-60">
                {scanning
                  ? 'Scanning for nearby Wi-Fi networks...'
                  : 'No other Wi-Fi networks found nearby.'}
              </div>
            ) : otherNetworks.length === 0 ? (
              <div className="px-2 py-2 text-[11.5px] opacity-55">
                No additional nearby networks detected.
              </div>
            ) : (
              <div className="space-y-0.5">{otherNetworks.map(renderNetworkRow)}</div>
            )}
          </div>

          {/* Join Hidden / Other Network */}
          <div className="pt-1 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                setSelectedSsid(null);
                setShowOtherForm((v) => !v);
              }}
              className="w-full flex items-center justify-between px-2 py-1.5 rounded-[8px] text-[12px] opacity-80 hover:opacity-100 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Plus className="w-3.5 h-3.5" />
                <span>Other Network...</span>
              </span>
              {showOtherForm ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              )}
            </button>

            {showOtherForm && (
              <form
                onSubmit={(e) => void handleConnectOther(e)}
                className="mt-1.5 p-2.5 rounded-[10px] solid-panel-card space-y-2"
              >
                <input
                  type="text"
                  value={otherSsid}
                  onChange={(e) => setOtherSsid(e.target.value)}
                  placeholder="Network Name (SSID)"
                  autoFocus
                  className="w-full px-2.5 py-1.5 rounded-[8px] bg-black/25 border border-white/15 text-[12px] outline-none focus:border-[#0a84ff] placeholder:opacity-50"
                />
                <div className="relative">
                  <input
                    type={otherShowPassword ? 'text' : 'password'}
                    value={otherPassword}
                    onChange={(e) => setOtherPassword(e.target.value)}
                    placeholder="Password (leave blank if open)"
                    className="w-full pl-2.5 pr-8 py-1.5 rounded-[8px] bg-black/25 border border-white/15 text-[12px] outline-none focus:border-[#0a84ff] placeholder:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setOtherShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 opacity-65 hover:opacity-100 cursor-pointer"
                  >
                    {otherShowPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[11.5px] opacity-85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={otherAutoConnect}
                    onChange={(e) => setOtherAutoConnect(e.target.checked)}
                    className="accent-[#0a84ff] cursor-pointer"
                  />
                  <span>Save &amp; connect automatically</span>
                </label>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowOtherForm(false)}
                    className="px-2.5 py-1 rounded-[7px] text-[11.5px] solid-panel-pill cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!otherSsid.trim() || busySsid === otherSsid.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[7px] text-[11.5px] font-semibold bg-[#0a84ff] hover:bg-[#0071e3] text-white transition-colors cursor-pointer disabled:opacity-45"
                  >
                    {busySsid === otherSsid.trim() && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>Join</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="mt-2 pt-2 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => {
              closeMenu();
              void runSystemAction('wifi_settings');
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[8px] text-[12px] hover:bg-[#0a84ff] hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 opacity-80" />
            <span>Wi-Fi Settings...</span>
          </button>
        </div>
      </div>
    </div>
  );
};
