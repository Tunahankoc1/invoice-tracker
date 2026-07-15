'use client';
import { useState, useEffect } from 'react';

const ARC_CHAIN_ID = '0x4CEF52';
const ARC_CHAIN_ID_DECIMAL = 5042002;
const ARC_RPC = 'https://rpc.testnet.arc.network';
const ARC_EXPLORER = 'https://testnet.arcscan.app';
const ARC_FAUCET = 'https://faucet.circle.com';
const USDC_ADDRESS = '0x3600000000000000000000000000000000000000';

const CLIENTS = [
  { name: 'Acme Corp', wallet: '0x0240a4A2168a33f207D793029951C49eC4C36AB5' },
  { name: 'TechVentures', wallet: '0x364176aEeC1cE9754B9CF27d2235B5D6357D9484' },
  { name: 'BlockChain Ltd', wallet: '0xEc5D9c3992cD19A340eea504CD85183EF72bbd96' },
  { name: 'CryptoStartup', wallet: '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef' },
  { name: 'DeFi Labs', wallet: '0xD4AdfcbD93a668e63bAd43567c4A011d170EE92B' },
  { name: 'Web3 Studio', wallet: '0xfeedfacefeedfacefeedfacefeedfacefeedface' },
  { name: 'Chain Capital', wallet: '0xbaddcafebaddcafebaddcafebaddcafebaddcafe' },
  { name: 'Pixel Works', wallet: '0x1111222233334444555566667777888899990000' },
  { name: 'Nova Digital', wallet: '0xaaaabbbbccccddddeeeeffffaaaabbbbccccdddd' },
  { name: 'Apex Systems', wallet: '0x0000111122223333444455556666777788889999' },
];

function randomClient() { return CLIENTS[Math.floor(Math.random() * CLIENTS.length)]; }

type Invoice = {
  id: string; client: string; amount: number; dueDate: string;
  clientWallet: string; description: string;
  status: 'pending' | 'paid' | 'overdue'; createdAt: string; txHash: string | null;
};

type WalletState = 'disconnected' | 'wrong_network' | 'connected';

const SAMPLE_INVOICES: Invoice[] = [
  { id:'INV-0001', client:'Acme Corp', amount:1500, dueDate:'2026-08-01', clientWallet:'0x0240a4A2168a33f207D793029951C49eC4C36AB5', description:'Web development services Q2 2026', status:'pending', createdAt:'2026-07-01T00:00:00.000Z', txHash:null },
  { id:'INV-0002', client:'TechVentures', amount:750, dueDate:'2026-07-10', clientWallet:'0x364176aEeC1cE9754B9CF27d2235B5D6357D9484', description:'UI/UX design consulting', status:'overdue', createdAt:'2026-06-15T00:00:00.000Z', txHash:null },
  { id:'INV-0003', client:'DeFi Labs', amount:3000, dueDate:'2026-06-30', clientWallet:'0xD4AdfcbD93a668e63bAd43567c4A011d170EE92B', description:'Smart contract audit', status:'paid', createdAt:'2026-06-01T00:00:00.000Z', txHash:'0xabc123def456' },
];

export default function Home() {
  const [walletState, setWalletState] = useState<WalletState>('disconnected');
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [nativeBalance, setNativeBalance] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>(SAMPLE_INVOICES);
  const [counter, setCounter] = useState(4);
  const [filter, setFilter] = useState('all');
  const [log, setLog] = useState<{msg: string; type: string}[]>([]);
  const [payModal, setPayModal] = useState<Invoice | null>(null);
  const [txPending, setTxPending] = useState(false);

  const initClient = randomClient();
  const [form, setForm] = useState({ client: initClient.name, amount: '', dueDate: '', clientWallet: initClient.wallet, description: '' });

  useEffect(() => {
    const saved = localStorage.getItem('arc_invoices');
    const cnt = localStorage.getItem('arc_invoice_counter');
    if (saved) setInvoices(JSON.parse(saved));
    if (cnt) setCounter(parseInt(cnt));
    const d = new Date(); d.setDate(d.getDate() + 30);
    setForm(f => ({ ...f, dueDate: d.toISOString().split('T')[0] }));
    checkExistingConnection();
  }, []);

  async function checkExistingConnection() {
    const eth = (window as any).ethereum;
    if (!eth) return;
    try {
      const accounts = await eth.request({ method: 'eth_accounts' });
      if (accounts.length > 0) {
        setWalletAddress(accounts[0]);
        const chainId = await eth.request({ method: 'eth_chainId' });
        if (chainId === ARC_CHAIN_ID) {
          setWalletState('connected');
          fetchNativeBalance(accounts[0]);
        } else {
          setWalletState('wrong_network');
        }
      }
    } catch {}
  }

  async function fetchNativeBalance(address: string) {
    const eth = (window as any).ethereum;
    if (!eth) return;
    try {
      const balance = await eth.request({ method: 'eth_getBalance', params: [address, 'latest'] });
      const balanceInUsdc = (parseInt(balance, 16) / 1e18).toFixed(4);
      setNativeBalance(balanceInUsdc);
    } catch {}
  }

  async function connectWallet() {
    const eth = (window as any).ethereum;
    if (!eth) { addLog('No wallet found! Install Rabby or MetaMask.', 'error'); return; }
    try {
      const accounts = await eth.request({ method: 'eth_requestAccounts' });
      setWalletAddress(accounts[0]);
      await switchToArc(accounts[0]);
    } catch (e: any) { addLog('Connection error: ' + e.message, 'error'); }
  }

  async function switchToArc(address?: string) {
    const eth = (window as any).ethereum;
    try {
      await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: ARC_CHAIN_ID }] });
      const accounts = await eth.request({ method: 'eth_accounts' });
      const addr = address || accounts[0];
      setWalletAddress(addr);
      setWalletState('connected');
      fetchNativeBalance(addr);
      addLog('Connected to Arc Testnet ✓', 'success');
    } catch (e: any) {
      if (e.code === 4902) {
        try {
          await eth.request({
            method: 'wallet_addEthereumChain',
            params: [{ chainId: ARC_CHAIN_ID, chainName: 'Arc Testnet', nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 }, rpcUrls: [ARC_RPC], blockExplorerUrls: [ARC_EXPLORER] }]
          });
          setWalletState('connected');
          addLog('Arc Testnet added and connected ✓', 'success');
        } catch (addErr: any) { addLog('Failed to add Arc Testnet: ' + addErr.message, 'error'); }
      } else {
        setWalletState('wrong_network');
        addLog('Wrong network. Please switch to Arc Testnet.', 'error');
      }
    }
  }

  function handleClientChange(name: string) {
    const found = CLIENTS.find(c => c.name === name);
    setForm(prev => ({ ...prev, client: name, clientWallet: found ? found.wallet : prev.clientWallet }));
  }

  function handleNewClient() {
    const c = randomClient();
    setForm(prev => ({ ...prev, client: c.name, clientWallet: c.wallet }));
  }

  function addLog(msg: string, type = '') {
    setLog(l => [...l, { msg: new Date().toLocaleTimeString() + ' — ' + msg, type }]);
  }

  function saveInvoices(inv: Invoice[]) {
    setInvoices(inv);
    localStorage.setItem('arc_invoices', JSON.stringify(inv));
  }

  function createInvoice() {
    if (!form.client) { addLog('Client name required!', 'error'); return; }
    if (!form.amount || parseFloat(form.amount) <= 0) { addLog('Valid amount required!', 'error'); return; }
    if (!form.dueDate) { addLog('Due date required!', 'error'); return; }
    const today = new Date().toISOString().split('T')[0];
    const inv: Invoice = {
      id: 'INV-' + String(counter).padStart(4, '0'),
      client: form.client, amount: parseFloat(form.amount), dueDate: form.dueDate,
      clientWallet: form.clientWallet, description: form.description,
      status: form.dueDate < today ? 'overdue' : 'pending',
      createdAt: new Date().toISOString(), txHash: null
    };
    const updated = [inv, ...invoices];
    saveInvoices(updated);
    const nc = counter + 1; setCounter(nc);
    localStorage.setItem('arc_invoice_counter', nc.toString());
    addLog('Invoice ' + inv.id + ' created — ' + inv.amount + ' USDC', 'success');
    const d = new Date(); d.setDate(d.getDate() + 30);
    const c = randomClient();
    setForm({ client: c.name, amount: '', dueDate: d.toISOString().split('T')[0], clientWallet: c.wallet, description: '' });
  }

  async function payInvoice(inv: Invoice) {
    if (walletState !== 'connected') { addLog('Connect to Arc Testnet first!', 'error'); return; }
    const eth = (window as any).ethereum;
    try {
      setTxPending(true);
      addLog('⏳ Sending ' + inv.amount + ' USDC to ' + inv.client + '...', 'info');
      setPayModal(null);

      const accounts = await eth.request({ method: 'eth_accounts' });
      const fromAddress = accounts[0];

      // ERC-20 USDC transfer — 6 decimals
      const amountInUnits = BigInt(Math.round(inv.amount * 1e6));
      const paddedAddress = inv.clientWallet.slice(2).padStart(64, '0');
      const paddedAmount = amountInUnits.toString(16).padStart(64, '0');
      const transferData = '0xa9059cbb' + paddedAddress + paddedAmount;

      const txHash = await eth.request({
        method: 'eth_sendTransaction',
        params: [{ from: fromAddress, to: USDC_ADDRESS, value: '0x0', data: transferData, chainId: ARC_CHAIN_ID }]
      });

      saveInvoices(invoices.map(i => i.id === inv.id ? { ...i, status: 'paid' as const, txHash } : i));
      addLog('✅ ' + inv.amount + ' USDC sent to ' + inv.client + '!', 'success');
      addLog('<a href="' + ARC_EXPLORER + '/tx/' + txHash + '" target="_blank" style="color:#60a5fa;text-decoration:underline;">View on Arc Explorer ↗</a>', 'info');
      if (fromAddress) fetchNativeBalance(fromAddress);
    } catch (e: any) {
      if (e.code === 4001) addLog('Transaction rejected by user.', 'error');
      else addLog('Payment error: ' + e.message, 'error');
    } finally { setTxPending(false); }
  }

  function deleteInvoice(id: string) { saveInvoices(invoices.filter(i => i.id !== id)); addLog('Deleted ' + id, 'info'); }
  function markOverdue(id: string) { saveInvoices(invoices.map(i => i.id === id ? { ...i, status: 'overdue' as const } : i)); }

  const filtered = filter === 'all' ? invoices : invoices.filter(i => i.status === filter);
  const total = invoices.reduce((s, i) => s + i.amount, 0);
  const paid = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.amount, 0);
  const pending = invoices.filter(i => i.status === 'pending').reduce((s, i) => s + i.amount, 0);
  const overdue = invoices.filter(i => i.status === 'overdue').reduce((s, i) => s + i.amount, 0);

  return (
    <main className="min-h-screen bg-[#0a0a14] text-slate-200 p-6 w-full">
      <div className="flex items-center gap-3 mb-1">
        <h1 className="text-2xl font-black text-violet-400">📄 Invoice Tracker</h1>
        <span className="text-xs bg-blue-900 text-blue-400 px-2 py-1 rounded-full border border-blue-700">Arc Testnet</span>
      </div>
      <p className="text-xs text-slate-500 mb-6">Stablecoin invoicing powered by USDC on Arc · Chain ID {ARC_CHAIN_ID_DECIMAL} · Gas: USDC</p>

      <div className="flex justify-between items-center bg-[#13132b] border border-[#2d2d5e] p-3 rounded-xl mb-4">
        <div className="flex gap-4 items-center">
          {walletState === 'connected' && nativeBalance && (
            <div className="text-xs text-slate-400">Gas USDC: <span className="text-violet-400 font-bold">{nativeBalance}</span></div>
          )}
          {walletAddress && <div className="text-xs text-slate-500">{walletAddress.slice(0,6)}...{walletAddress.slice(-4)}</div>}
        </div>
        <div className="flex gap-2">
          {walletState === 'disconnected' && (
            <button onClick={connectWallet} className="px-3 py-2 rounded-lg text-xs font-bold bg-violet-700 text-white hover:bg-violet-600">Connect Wallet</button>
          )}
          {walletState === 'wrong_network' && (
            <button onClick={() => switchToArc()} className="px-3 py-2 rounded-lg text-xs font-bold bg-amber-600 text-white hover:bg-amber-500">⚠ Switch to Arc Testnet</button>
          )}
          {walletState === 'connected' && (
            <span className="px-3 py-2 rounded-lg text-xs font-bold bg-emerald-700 text-white">✅ Arc Testnet</span>
          )}
        </div>
      </div>

      {walletState === 'wrong_network' && (
        <div className="bg-amber-900/30 border border-amber-700 rounded-xl p-3 mb-4 text-xs text-amber-400">
          ⚠ Wrong network detected. Please switch to Arc Testnet (Chain ID: {ARC_CHAIN_ID_DECIMAL}).
        </div>
      )}

      {walletState === 'connected' && nativeBalance && parseFloat(nativeBalance) < 0.01 && (
        <div className="bg-red-900/30 border border-red-700 rounded-xl p-3 mb-4 text-xs text-red-400 flex justify-between items-center">
          <span>⚠ Low native gas USDC. You may not be able to send transactions.</span>
          <a href={ARC_FAUCET} target="_blank" className="text-blue-400 hover:underline ml-2">Get USDC from faucet ↗</a>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[{label:'Total',val:total,color:'text-violet-400'},{label:'Paid',val:paid,color:'text-emerald-400'},{label:'Pending',val:pending,color:'text-amber-400'},{label:'Overdue',val:overdue,color:'text-red-400'}].map(s => (
          <div key={s.label} className="bg-[#13132b] border border-[#2d2d5e] rounded-xl p-4">
            <div className="text-xs text-slate-500 mb-1">{s.label}</div>
            <div className={`text-lg font-black ${s.color}`}>{s.val.toFixed(2)} USDC</div>
          </div>
        ))}
      </div>

      <div className="bg-[#13132b] border border-[#2d2d5e] rounded-xl p-5 mb-6">
        <h2 className="font-bold text-base mb-4">➕ Create Invoice</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide block mb-1">Client Name</label>
            <div className="flex gap-2">
              <select value={form.client} onChange={e => handleClientChange(e.target.value)}
                className="flex-1 bg-[#0d0d1a] border border-[#2d2d5e] text-slate-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-violet-500">
                {CLIENTS.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
              <button onClick={handleNewClient} className="px-3 py-2 bg-[#1e1e3f] border border-[#2d2d5e] text-slate-300 rounded-lg text-xs font-bold hover:border-violet-500 hover:text-violet-400">
                New Client
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide block mb-1">Amount (USDC)</label>
            <input type="number" placeholder="500" value={form.amount}
              onChange={e => setForm(prev => ({ ...prev, amount: e.target.value }))}
              className="w-full bg-[#0d0d1a] border border-[#2d2d5e] text-slate-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-violet-500" />
          </div>
          <div>
            <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide block mb-1">Due Date</label>
            <input type="date" value={form.dueDate}
              onChange={e => setForm(prev => ({ ...prev, dueDate: e.target.value }))}
              className="w-full bg-[#0d0d1a] border border-[#2d2d5e] text-slate-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-violet-500" />
          </div>
          <div>
            <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide block mb-1">Client Wallet (Arc)</label>
            <input type="text" value={form.clientWallet} readOnly
              className="w-full bg-[#0d0d1a] border border-[#2d2d5e] text-slate-400 px-3 py-2 rounded-lg text-sm cursor-not-allowed" />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400 font-semibold uppercase tracking-wide block mb-1">Description</label>
            <textarea placeholder="Web development services..." value={form.description}
              onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
              className="w-full bg-[#0d0d1a] border border-[#2d2d5e] text-slate-200 px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-violet-500 resize-none h-20" />
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={createInvoice} className="bg-violet-700 hover:bg-violet-600 text-white px-4 py-2 rounded-lg font-bold text-sm">Create Invoice</button>
          <button onClick={() => { const c = randomClient(); const d = new Date(); d.setDate(d.getDate()+30); setForm({ client: c.name, amount: '', dueDate: d.toISOString().split('T')[0], clientWallet: c.wallet, description: '' }); }}
            className="border border-violet-700 text-violet-400 px-4 py-2 rounded-lg font-bold text-sm">Clear</button>
        </div>
      </div>

      <div className="bg-[#13132b] border border-[#2d2d5e] rounded-xl p-5 mb-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-bold text-base">📋 Invoices</h2>
          <select value={filter} onChange={e => setFilter(e.target.value)} className="bg-[#0d0d1a] border border-[#2d2d5e] text-slate-200 px-3 py-1 rounded-lg text-xs focus:outline-none">
            <option value="all">All</option><option value="pending">Pending</option><option value="paid">Paid</option><option value="overdue">Overdue</option>
          </select>
        </div>
        {filtered.length === 0 ? <div className="text-center text-slate-500 py-10">No invoices found.</div> : (
          <div className="flex flex-col gap-3">
            {filtered.map(inv => (
              <div key={inv.id} className={`bg-[#0d0d1a] border border-[#2d2d5e] rounded-xl p-4 flex flex-wrap gap-3 items-center border-l-4 ${inv.status==='paid'?'border-l-emerald-500':inv.status==='overdue'?'border-l-red-500':'border-l-amber-500'}`}>
                <div className="text-xs text-slate-500 font-bold w-20">{inv.id}</div>
                <div className="flex-1 min-w-32">
                  <div className="font-bold text-sm">{inv.client}</div>
                  <div className="text-xs text-slate-400">{inv.description || '—'}</div>
                  {inv.txHash && (
                    <a href={ARC_EXPLORER+'/tx/'+inv.txHash} target="_blank" className="text-xs text-blue-400 hover:underline">
                      View on Arc Explorer ↗
                    </a>
                  )}
                </div>
                <div className="text-right">
                  <div className="font-black text-violet-400">{inv.amount} USDC</div>
                  <div className="text-xs text-slate-500">Due: {inv.dueDate}</div>
                </div>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${inv.status==='paid'?'bg-emerald-900 text-emerald-400':inv.status==='overdue'?'bg-red-900 text-red-400':'bg-amber-900 text-amber-400'}`}>
                  {inv.status==='paid'?'✓ Paid':inv.status==='overdue'?'⚠ Overdue':'⏳ Pending'}
                </span>
                <div className="flex gap-2">
                  {inv.status!=='paid' && (
                    <button onClick={() => setPayModal(inv)} disabled={walletState !== 'connected' || txPending}
                      className="bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-1 rounded-lg text-xs font-bold">
                      {txPending ? '⏳' : 'Pay'}
                    </button>
                  )}
                  {inv.status==='pending' && (
                    <button onClick={() => markOverdue(inv.id)} className="bg-red-800 hover:bg-red-700 text-white px-3 py-1 rounded-lg text-xs font-bold">Overdue</button>
                  )}
                  <button onClick={() => deleteInvoice(inv.id)} className="border border-slate-600 text-slate-400 px-3 py-1 rounded-lg text-xs font-bold hover:bg-slate-800">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-[#0f1f3d] border border-[#1e3a5f] rounded-xl p-4 mb-6 text-xs text-blue-400">
        <div className="font-bold mb-2">Arc Testnet Info</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div>Chain ID: <span className="text-white">{ARC_CHAIN_ID_DECIMAL}</span></div>
          <div>Gas Token: <span className="text-white">USDC (18 dec)</span></div>
          <div>ERC-20 USDC: <span className="text-white">6 decimals</span></div>
          <div><a href={ARC_FAUCET} target="_blank" className="text-blue-300 hover:underline">Get test USDC ↗</a></div>
        </div>
      </div>

      <div className="bg-[#13132b] border border-[#2d2d5e] rounded-xl p-4 mb-6">
        <h2 className="font-bold text-sm mb-3">📡 Activity Log</h2>
        <div className="max-h-28 overflow-y-auto flex flex-col gap-1">
          {log.length===0 ? <div className="text-xs text-slate-500">No activity yet.</div> :
            log.map((l,i) => (
              <div key={i}
                className={`text-xs ${l.type==='success'?'text-emerald-400':l.type==='error'?'text-red-400':l.type==='info'?'text-blue-400':'text-slate-400'}`}
                dangerouslySetInnerHTML={{__html: l.msg}}
              />
            ))}
        </div>
      </div>

      {payModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-[#13132b] border border-[#2d2d5e] rounded-2xl p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-black text-violet-400 mb-4">💳 Pay Invoice</h3>
            <div className="text-center">
              <div className="text-xs text-slate-400 mb-1">{payModal.id}</div>
              <div className="font-bold text-base mb-1">{payModal.client}</div>
              <div className="text-xs text-slate-400 mb-1">{payModal.description || '—'}</div>
              <div className="text-xs text-slate-500 mb-4 font-mono">{payModal.clientWallet.slice(0,10)}...{payModal.clientWallet.slice(-8)}</div>
              <div className="text-3xl font-black text-emerald-400 mb-2">{payModal.amount} USDC</div>
              <div className="text-xs text-slate-500">Due: {payModal.dueDate}</div>
            </div>
            {walletState !== 'connected' && (
              <div className="mt-4 text-xs text-amber-400 text-center bg-amber-900/30 p-2 rounded-lg">
                Connect to Arc Testnet to pay
              </div>
            )}
            <div className="flex gap-3 mt-6">
              <button onClick={() => payInvoice(payModal)} disabled={walletState !== 'connected' || txPending}
                className="flex-1 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white py-2 rounded-lg font-bold">
                {txPending ? '⏳ Pending...' : 'Pay with USDC'}
              </button>
              <button onClick={() => setPayModal(null)} className="flex-1 border border-slate-600 text-slate-400 py-2 rounded-lg font-bold">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
