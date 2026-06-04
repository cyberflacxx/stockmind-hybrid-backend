'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  LayoutDashboard,
  Layers,
  Loader2,
  Radio,
  Scan,
  StopCircle,
  Trash2,
  XCircle,
} from 'lucide-react';

import CsvTitleAssist from '@/components/CsvTitleAssist';
import StatusBadge from '@/components/StatusBadge';
import { parseLocation } from '@/lib/location';
import { createClient } from '@/lib/supabase/client';
import { BookCopyWithMaster, CsvTitleCandidate } from '@/types';

type AppMode = 'home' | 'single' | 'bulk';
type SinglePhase = 'waiting' | 'checking' | 'exists' | 'new_tag' | 'saving' | 'saved' | 'error';

interface SingleForm {
  title: string;
  isbn: string;
  category: string;
  author: string;
  publisher: string;
  edition: string;
  list_price: string;
  location: string;
}

const singleInitialForm: SingleForm = {
  title: '',
  isbn: '',
  category: '',
  author: '',
  publisher: '',
  edition: '',
  list_price: '',
  location: '',
};

export default function ScanPage() {
  const [mode, setMode] = useState<AppMode>('home');

  return (
    <div className="min-h-screen bg-white text-[#1f2937] flex flex-col max-w-md mx-auto">
      {mode === 'home' && <HomeScreen onSelect={setMode} />}
      {mode === 'single' && <SingleMode onBack={() => setMode('home')} />}
      {mode === 'bulk' && <BulkMode onBack={() => setMode('home')} />}
    </div>
  );
}

function HomeScreen({ onSelect }: { onSelect: (mode: AppMode) => void }) {
  return (
    <div className="flex flex-col min-h-screen px-5 pt-10 pb-8">
      <div className="flex items-center gap-3 mb-10">
        <div className="w-9 h-9 relative rounded-lg overflow-hidden border border-[#f3c6cc] bg-white">
          <Image src="/aiec-logo.png" alt="AIEC" fill className="object-contain p-1" />
        </div>
        <div>
          <div className="text-[#1f2937] font-bold text-lg leading-none">StockMind</div>
          <div className="text-[#6b7280] text-xs mt-0.5">RFID Scanner</div>
        </div>
      </div>

      <div className="flex-1 flex flex-col gap-4">
        <button
          onClick={() => onSelect('single')}
          className="w-full text-left bg-[#161616] border border-[#2a2a2a] rounded-2xl p-5 hover:border-[#3a3a3a] active:scale-[0.98] transition-all"
        >
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#1e1e1e] border border-[#2a2a2a] flex items-center justify-center">
              <Scan size={18} className="text-white" />
            </div>
            <span className="text-[10px] text-[#444] border border-[#222] rounded px-2 py-0.5 font-medium uppercase tracking-wider">
              Single
            </span>
          </div>
          <div className="text-white font-semibold text-base mb-1">Single Add</div>
          <div className="text-[#555] text-sm leading-relaxed">
            Scan one tag, verify if already registered, then save title details if needed.
          </div>
        </button>

        <button
          onClick={() => onSelect('bulk')}
          className="w-full text-left bg-[#161616] border border-[#2a2a2a] rounded-2xl p-5 hover:border-[#3a3a3a] active:scale-[0.98] transition-all"
        >
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#1e1e1e] border border-[#2a2a2a] flex items-center justify-center">
              <Layers size={18} className="text-white" />
            </div>
            <span className="text-[10px] text-[#444] border border-[#222] rounded px-2 py-0.5 font-medium uppercase tracking-wider">
              Bulk
            </span>
          </div>
          <div className="text-white font-semibold text-base mb-1">Bulk Scan</div>
          <div className="text-[#555] text-sm leading-relaxed">
            Scan tags and broadcast them live to the desktop Bulk Add page.
          </div>
        </button>
      </div>

      <div className="mt-8 pt-6 border-t border-[#1a1a1a]">
        <Link href="/" className="flex items-center gap-2 text-xs text-[#444] hover:text-[#888] transition-colors">
          <LayoutDashboard size={13} />
          Open Dashboard
        </Link>
      </div>
    </div>
  );
}

function SingleMode({ onBack }: { onBack: () => void }) {
  const supabase = createClient();
  const [phase, setPhase] = useState<SinglePhase>('waiting');
  const [epc, setEpc] = useState('');
  const [existing, setExisting] = useState<BookCopyWithMaster | null>(null);
  const [form, setForm] = useState<SingleForm>(singleInitialForm);
  const [error, setError] = useState('');
  const [scanInput, setScanInput] = useState('');
  const scanInputRef = useRef<HTMLInputElement>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyCsvCandidate = useCallback((candidate: CsvTitleCandidate) => {
    setForm((prev) => ({
      ...prev,
      title: candidate.title || prev.title,
      isbn: candidate.isbn || prev.isbn,
      category: candidate.category || prev.category,
      author: candidate.author || prev.author,
      publisher: candidate.publisher || prev.publisher,
      edition: candidate.edition || prev.edition,
      list_price: candidate.list_price || prev.list_price,
      location: candidate.location || prev.location,
    }));
  }, []);

  const handleEpc = useCallback(
    async (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) {
        return;
      }
      setEpc(trimmed);
      setError('');
      setPhase('checking');

      const { data, error: dbErr } = await supabase
        .from('book_copies')
        .select('*, books_master(*)')
        .eq('epc_tag', trimmed)
        .maybeSingle();

      if (dbErr) {
        setError(dbErr.message);
        setPhase('error');
        return;
      }

      void supabase.channel('rfid-scan').send({
        type: 'broadcast',
        event: 'epc_scanned',
        payload: { epc: trimmed, from: 'handheld' },
      });

      if (data) {
        setExisting(data as BookCopyWithMaster);
        setPhase('exists');
      } else {
        setExisting(null);
        setPhase('new_tag');
      }
    },
    [supabase]
  );

  const handleSave = async () => {
    if (!form.title.trim()) {
      setError('Title is required.');
      return;
    }
    setPhase('saving');
    setError('');

    const parsedLocation = parseLocation({ location: form.location || null });
    const res = await fetch('/api/inventory/single', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        epc,
        title: form.title.trim(),
        isbn: form.isbn || null,
        category: form.category || null,
        author: form.author || null,
        publisher: form.publisher || null,
        edition: form.edition || null,
        list_price: form.list_price ? Number(form.list_price) : null,
        location: form.location || null,
        location_type: parsedLocation.locationType,
        location_name: parsedLocation.locationName,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Failed to save record.');
      setPhase('error');
      return;
    }
    setPhase('saved');
  };

  const reset = () => {
    setPhase('waiting');
    setEpc('');
    setExisting(null);
    setForm(singleInitialForm);
    setError('');
    setScanInput('');
  };

  const handleScanInputChange = (value: string) => {
    setScanInput(value);
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
    }
    if (value.length >= 8) {
      scanTimerRef.current = setTimeout(() => {
        if (value.trim().length >= 4) {
          void handleEpc(value.trim());
          setScanInput('');
        }
      }, 250);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <div className="flex items-center gap-3 px-5 pt-8 pb-6">
        <button
          onClick={onBack}
          className="w-8 h-8 rounded-lg border border-[#2a2a2a] flex items-center justify-center text-[#666] hover:text-white transition-colors"
        >
          <ArrowLeft size={15} />
        </button>
        <div>
          <div className="text-white font-semibold">Single Add</div>
          <div className="text-[#444] text-xs">Scan, verify, register</div>
        </div>
      </div>

      <div className="flex-1 px-5 pb-8 space-y-4">
        <div
          className={`rounded-2xl p-5 border transition-colors ${
            phase === 'waiting'
              ? 'border-[#2a2a2a] bg-[#161616]'
              : phase === 'exists'
                ? 'border-amber-500/30 bg-amber-500/5'
                : phase === 'saved'
                  ? 'border-emerald-500/30 bg-emerald-500/5'
                  : phase === 'error'
                    ? 'border-red-500/30 bg-red-500/5'
                    : 'border-blue-500/30 bg-blue-500/5'
          }`}
        >
          <div className="flex items-center gap-3">
            {phase === 'waiting' && <Radio size={20} className="text-[#444] scan-pulse" />}
            {phase === 'checking' && <Loader2 size={20} className="text-blue-400 animate-spin" />}
            {phase === 'exists' && <CheckCircle2 size={20} className="text-amber-400" />}
            {phase === 'new_tag' && <Scan size={20} className="text-white" />}
            {phase === 'saving' && <Loader2 size={20} className="text-white animate-spin" />}
            {phase === 'saved' && <CheckCircle2 size={20} className="text-emerald-400" />}
            {phase === 'error' && <XCircle size={20} className="text-red-400" />}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-white">
                {phase === 'waiting' && 'Ready to scan'}
                {phase === 'checking' && 'Checking database'}
                {phase === 'exists' && 'Already registered'}
                {phase === 'new_tag' && 'New tag detected'}
                {phase === 'saving' && 'Saving'}
                {phase === 'saved' && 'Saved'}
                {phase === 'error' && 'Error'}
              </div>
              {epc && <code className="text-xs text-[#555] font-mono truncate block mt-0.5">{epc}</code>}
            </div>
          </div>

          {phase === 'exists' && existing && (
            <div className="mt-4 space-y-3 border-t border-[#2a2a2a] pt-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-[#444] text-xs mb-0.5">Title</div>
                  <div className="text-white font-medium leading-tight">{existing.books_master?.title}</div>
                </div>
                <div>
                  <div className="text-[#444] text-xs mb-0.5">Status</div>
                  <div className="mt-0.5">
                    <StatusBadge status={existing.status} />
                  </div>
                </div>
                <div>
                  <div className="text-[#444] text-xs mb-0.5">Category</div>
                  <div className="text-[#888]">{existing.books_master?.category ?? '-'}</div>
                </div>
                <div>
                  <div className="text-[#444] text-xs mb-0.5">Location</div>
                  <div className="text-[#888]">{existing.location ?? '-'}</div>
                </div>
              </div>
              <button
                onClick={reset}
                className="w-full py-3 rounded-xl border border-[#2a2a2a] text-[#888] hover:text-white hover:border-[#3a3a3a] transition-colors text-sm"
              >
                Scan another
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">{error}</div>
        )}

        {phase === 'new_tag' && (
          <div className="border border-[#2a2a2a] rounded-2xl p-5 bg-[#161616] space-y-4">
            <div className="text-sm font-semibold text-white">Register this tag</div>

            <CsvTitleAssist onSelect={applyCsvCandidate} />

            <div>
              <label className="text-xs text-[#444] font-medium block mb-1.5">
                Title <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="Book title"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#444] font-medium block mb-1.5">ISBN</label>
                <input
                  type="text"
                  value={form.isbn}
                  onChange={(event) => setForm({ ...form, isbn: event.target.value })}
                  placeholder="ISBN"
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
                />
              </div>
              <div>
                <label className="text-xs text-[#444] font-medium block mb-1.5">Category</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                  placeholder="Category"
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-[#444] font-medium block mb-1.5">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
                placeholder="e.g. Warehouse: Main Warehouse"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={form.author}
                onChange={(event) => setForm({ ...form, author: event.target.value })}
                placeholder="Author"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
              />
              <input
                type="text"
                value={form.publisher}
                onChange={(event) => setForm({ ...form, publisher: event.target.value })}
                placeholder="Publisher"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={form.edition}
                onChange={(event) => setForm({ ...form, edition: event.target.value })}
                placeholder="Edition"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.list_price}
                onChange={(event) => setForm({ ...form, list_price: event.target.value })}
                placeholder="List price"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder-[#444] focus:outline-none focus:border-[#555]"
              />
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={handleSave}
                className="flex-1 py-3 rounded-xl bg-white text-black font-semibold text-sm hover:bg-[#e6e6e6] transition-colors"
              >
                Save to Inventory
              </button>
              <button
                onClick={reset}
                className="px-4 py-3 rounded-xl border border-[#2a2a2a] text-[#888] hover:text-white hover:border-[#3a3a3a] transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {(phase === 'waiting' || phase === 'error' || phase === 'saved') && (
          <div className="border border-emerald-500/20 rounded-2xl p-4 bg-emerald-500/5">
            <div className="text-emerald-400 text-xs font-semibold mb-3">Tap here, then pull trigger</div>
            <input
              ref={scanInputRef}
              type="text"
              value={scanInput}
              onChange={(event) => handleScanInputChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') {
                  return;
                }
                if (scanInput.trim().length >= 4) {
                  void handleEpc(scanInput.trim());
                  setScanInput('');
                }
                event.preventDefault();
              }}
              placeholder="Tap to focus and scan"
              className="w-full bg-[#0a0a0a] border border-[#2a2a2a] rounded-xl px-4 py-4 text-white font-mono text-base placeholder:text-[#333] focus:outline-none focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        )}
      </div>
    </div>
  );
}

function BulkMode({ onBack }: { onBack: () => void }) {
  const supabase = createClient();
  const [isScanning, setIsScanning] = useState(false);
  const [tags, setTags] = useState<Array<{ epc: string; at: Date }>>([]);
  const [scanInput, setScanInput] = useState('');
  const epcSet = useRef<Set<string>>(new Set());
  const scanInputRef = useRef<HTMLInputElement>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleEpc = useCallback(
    (raw: string) => {
      const epc = raw.trim().toUpperCase();
      if (!epc || epcSet.current.has(epc)) {
        return;
      }
      epcSet.current.add(epc);
      setTags((prev) => [{ epc, at: new Date() }, ...prev]);
      void supabase.channel('rfid-bulk').send({
        type: 'broadcast',
        event: 'bulk_epc',
        payload: { epc, from: 'handheld' },
      });
    },
    [supabase]
  );

  useEffect(() => {
    window.onRFIDScan = (epc: string) => {
      if (isScanning) {
        handleEpc(epc);
      }
    };
  }, [handleEpc, isScanning]);

  const handleScanInputChange = (value: string) => {
    setScanInput(value);
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
    }
    if (value.length >= 8) {
      scanTimerRef.current = setTimeout(() => {
        if (value.trim().length >= 4 && isScanning) {
          handleEpc(value.trim());
          setScanInput('');
        }
      }, 250);
    }
  };

  const reset = () => {
    epcSet.current.clear();
    setTags([]);
    setScanInput('');
    setIsScanning(false);
  };

  return (
    <div className="flex flex-col min-h-screen">
      <div className="flex items-center gap-3 px-5 pt-8 pb-4">
        <button
          onClick={onBack}
          className="w-8 h-8 rounded-lg border border-[#2a2a2a] flex items-center justify-center text-[#666] hover:text-white transition-colors"
        >
          <ArrowLeft size={15} />
        </button>
        <div>
          <div className="text-white font-semibold">Bulk Scan</div>
          <div className="text-[#444] text-xs">Broadcast tags to desktop Bulk Add</div>
        </div>
      </div>

      <div className="flex-1 px-5 pb-8 space-y-4">
        <div className="border border-[#2a2a2a] bg-[#111] rounded-2xl p-4 flex items-start gap-3">
          <LayoutDashboard size={16} className="text-blue-400 mt-0.5 shrink-0" />
          <div>
            <div className="text-white text-sm font-semibold">Details are entered on desktop</div>
            <div className="text-[#555] text-xs mt-0.5 leading-relaxed">
              Open desktop Bulk Add and start scanning there. Tags captured here appear instantly on desktop.
            </div>
          </div>
        </div>

        <button
          onClick={() => {
            setIsScanning((value) => !value);
            if (!isScanning) {
              setTimeout(() => scanInputRef.current?.focus(), 100);
            }
          }}
          className={`w-full py-5 rounded-2xl font-bold text-base transition-all active:scale-[0.98] flex items-center justify-center gap-3 ${
            isScanning ? 'bg-red-500/10 border border-red-500/30 text-red-400' : 'bg-white text-black hover:bg-[#e6e6e6]'
          }`}
        >
          {isScanning ? <StopCircle size={20} /> : <Scan size={20} />}
          {isScanning ? 'Stop Scanning' : 'Start Scanning'}
        </button>

        {isScanning && (
          <div className="border border-blue-500/20 rounded-2xl p-4 bg-blue-500/5">
            <div className="text-blue-400 text-xs font-semibold mb-3">Tap here, then pull trigger</div>
            <input
              ref={scanInputRef}
              type="text"
              value={scanInput}
              onChange={(event) => handleScanInputChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') {
                  return;
                }
                if (scanInput.trim().length >= 4) {
                  handleEpc(scanInput.trim());
                  setScanInput('');
                }
                event.preventDefault();
              }}
              placeholder="Tap to focus and scan tags"
              className="w-full bg-[#0a0a0a] border border-[#2a2a2a] rounded-xl px-4 py-4 text-white font-mono text-base placeholder:text-[#333] focus:outline-none focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        )}

        {tags.length > 0 && (
          <div className="border border-[#2a2a2a] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1a1a1a] bg-[#111] flex justify-between items-center">
              <span className="text-xs text-[#555] font-medium uppercase tracking-wider">Scanned ({tags.length})</span>
              <button onClick={reset} className="text-[#333] hover:text-red-400 text-xs transition-colors flex items-center gap-1">
                <Trash2 size={11} />
                Clear
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-[#1a1a1a]">
              {tags.map((tag) => (
                <div key={tag.epc} className="flex items-center gap-3 px-4 py-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                  <code className="text-xs text-[#888] font-mono flex-1 truncate">{tag.epc}</code>
                  <span className="text-[10px] text-[#333] shrink-0">{tag.at.toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
