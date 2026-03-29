'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Edit3,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';

import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import SelectOrAdd from '@/components/SelectOrAdd';
import StatusBadge from '@/components/StatusBadge';
import { useSettings } from '@/hooks/useSettings';
import { InventoryListRow } from '@/types';

interface InventoryResponse {
  items: InventoryListRow[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

interface EditState {
  copyId: string;
  titleId: string;
  epc_tag: string;
  location: string;
  status: 'in_stock' | 'checked_out' | 'lost';
  title: string;
  isbn: string;
  category: string;
  author: string;
  publisher: string;
  edition: string;
  list_price: string;
}

const REFRESH_INTERVAL_MS = 15000;
const PAGE_SIZE = 40;

function toQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') {
      continue;
    }
    search.set(key, String(value));
  }
  return search.toString();
}

function readError(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') {
    return fallback;
  }
  const error = (data as { error?: unknown }).error;
  return typeof error === 'string' && error.trim() ? error : fallback;
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString('en-GB');
}

export default function InventoryPage() {
  const { categories, locations, addCategory, addLocation } = useSettings();

  const [items, setItems] = useState<InventoryListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | 'in_stock' | 'checked_out' | 'lost'>('all');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [editing, setEditing] = useState<EditState | null>(null);

  const fetchInventory = useCallback(
    async (options?: { quiet?: boolean }) => {
      const quiet = options?.quiet ?? false;
      if (quiet) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      const query = toQuery({
        q,
        status,
        category,
        location,
        page,
        page_size: PAGE_SIZE,
      });
      const res = await fetch(`/api/inventory?${query}`, { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as Partial<InventoryResponse> & {
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? 'Failed to load inventory.');
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(typeof data.total === 'number' ? data.total : 0);
      setTotalPages(typeof data.total_pages === 'number' ? Math.max(1, data.total_pages) : 1);
      setLastUpdated(new Date());
      setLoading(false);
      setRefreshing(false);
    },
    [category, location, page, q, status]
  );

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void fetchInventory();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [fetchInventory]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void fetchInventory({ quiet: true });
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [fetchInventory]);

  const setFilterWithReset = <T,>(setter: (value: T) => void, value: T) => {
    setter(value);
    setPage(1);
  };

  const beginEdit = (row: InventoryListRow) => {
    setEditing({
      copyId: row.id,
      titleId: row.book?.id ?? '',
      epc_tag: row.epc_tag,
      location: row.location ?? '',
      status: row.status === 'sold' ? 'checked_out' : row.status,
      title: row.book?.title ?? '',
      isbn: row.book?.isbn ?? '',
      category: row.book?.category ?? '',
      author: row.book?.author ?? '',
      publisher: row.book?.publisher ?? '',
      edition: row.book?.edition ?? '',
      list_price:
        row.book?.list_price === null || row.book?.list_price === undefined
          ? ''
          : String(row.book?.list_price),
    });
    setError('');
    setSuccess('');
  };

  const closeEdit = () => {
    setEditing(null);
  };

  const saveCopy = async () => {
    if (!editing) {
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');

    const res = await fetch(`/api/inventory/copies/${editing.copyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        epc_tag: editing.epc_tag,
        location: editing.location || null,
        status: editing.status,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      setError(readError(data, 'Failed to update copy.'));
      setSaving(false);
      return;
    }

    setSuccess('Copy details updated.');
    setSaving(false);
    await fetchInventory({ quiet: true });
  };

  const saveTitle = async () => {
    if (!editing || !editing.titleId) {
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');

    const res = await fetch(`/api/inventory/titles/${editing.titleId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: editing.title,
        isbn: editing.isbn || null,
        category: editing.category || null,
        author: editing.author || null,
        publisher: editing.publisher || null,
        edition: editing.edition || null,
        list_price: editing.list_price ? Number(editing.list_price) : null,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      setError(readError(data, 'Failed to update title.'));
      setSaving(false);
      return;
    }

    setSuccess('Title metadata updated.');
    setSaving(false);
    await fetchInventory({ quiet: true });
  };

  const deleteCopy = async (mode: 'soft' | 'hard') => {
    if (!editing) {
      return;
    }

    if (mode === 'soft') {
      if (!window.confirm('Soft-delete this copy? It can be recovered from sync history if needed.')) {
        return;
      }
    } else {
      const token = window.prompt('Type DELETE to hard-delete this copy permanently.');
      if (token !== 'DELETE') {
        return;
      }
    }

    setSaving(true);
    setError('');
    setSuccess('');

    const res = await fetch(`/api/inventory/copies/${editing.copyId}?mode=${mode}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: mode === 'hard' ? 'DELETE' : '' }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      setError(readError(data, 'Failed to delete copy.'));
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccess(`Copy ${mode === 'hard' ? 'hard-deleted' : 'soft-deleted'}.`);
    closeEdit();
    await fetchInventory({ quiet: true });
  };

  const deleteTitle = async (mode: 'soft' | 'hard') => {
    if (!editing || !editing.titleId) {
      return;
    }

    if (mode === 'soft') {
      if (!window.confirm('Soft-delete this title? Linked active copies should already be cleared.')) {
        return;
      }
    } else {
      const token = window.prompt('Type DELETE to hard-delete this title permanently.');
      if (token !== 'DELETE') {
        return;
      }
    }

    setSaving(true);
    setError('');
    setSuccess('');

    const res = await fetch(`/api/inventory/titles/${editing.titleId}?mode=${mode}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: mode === 'hard' ? 'DELETE' : '' }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      setError(readError(data, 'Failed to delete title.'));
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccess(`Title ${mode === 'hard' ? 'hard-deleted' : 'soft-deleted'}.`);
    closeEdit();
    await fetchInventory({ quiet: true });
  };

  const rangeText = useMemo(() => {
    if (total === 0) {
      return '0 records';
    }
    const start = (page - 1) * PAGE_SIZE + 1;
    const end = Math.min(total, start + items.length - 1);
    return `${start}-${end} of ${total}`;
  }, [items.length, page, total]);

  const pageSummary = useMemo(() => {
    const assignedShelfNames = new Set(
      items
        .map((item) => item.location?.trim())
        .filter((value): value is string => Boolean(value))
        .map((value) => value.toLowerCase())
    );
    const shelved = assignedShelfNames.size;
    const unshelved = items.filter((item) => !item.location?.trim()).length;
    const inStock = items.filter((item) => item.status === 'in_stock').length;
    const activeTitles = new Set(items.map((item) => item.book?.id).filter(Boolean)).size;
    return { shelved, unshelved, inStock, activeTitles };
  }, [items]);

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <section className="rk-surface rounded-[28px] p-6 lg:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#f3c6cc] bg-[#fff5f6] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#9f1027]">
                <BookOpen size={14} />
                Inventory Control
              </div>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#1f2937]">Live inventory table with shelf visibility.</h1>
              <p className="mt-3 text-sm leading-6 text-[#6b7280] sm:text-base">
                This page mirrors the mobile inventory workflow. When shelves or locations are assigned during tagging on
                the app, the table below refreshes automatically and shows the updated shelf against the same ISBN and EPC.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:w-[360px]">
              <div className="rounded-2xl border border-[#f3c6cc] bg-white px-4 py-3 shadow-[0_12px_32px_rgba(200,16,46,0.08)]">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9f1027]">Auto refresh</p>
                <p className="mt-2 text-sm text-[#374151]">
                  {lastUpdated ? `Last update ${lastUpdated.toLocaleTimeString()}` : 'Waiting for first load'}
                </p>
                <p className="mt-1 text-xs text-[#6b7280]">Pulls fresh inventory every 15 seconds.</p>
              </div>
              <button
                onClick={() => void fetchInventory({ quiet: true })}
                disabled={loading || refreshing}
                className="rk-button-primary inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-50"
              >
                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                {refreshing ? 'Refreshing' : 'Refresh now'}
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Filtered records', value: total, hint: rangeText },
            { label: 'Shelves assigned', value: pageSummary.shelved, hint: 'Unique visible shelf/location names' },
            { label: 'Awaiting shelf', value: pageSummary.unshelved, hint: 'Visible rows without location assignment' },
            { label: 'Titles visible', value: pageSummary.activeTitles, hint: `${pageSummary.inStock} visible rows currently in stock` },
          ].map((card) => (
            <div key={card.label} className="rk-card p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9f1027]">{card.label}</p>
              <div className="mt-3 text-3xl font-bold text-[#1f2937]">
                {loading ? <span className="inline-block h-9 w-16 rounded-lg bg-[#f7d8dd] animate-pulse" /> : card.value}
              </div>
              <p className="mt-2 text-sm text-[#6b7280]">{card.hint}</p>
            </div>
          ))}
        </section>

        <section className="rk-surface rounded-[28px] p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="relative md:col-span-2">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9ca3af]" />
              <input
                type="text"
                value={q}
                onChange={(event) => setFilterWithReset(setQ, event.target.value)}
                placeholder="Search title, ISBN, EPC, category, location..."
                className="rk-input w-full pl-9 pr-4 py-2.5 text-sm"
              />
            </div>

            <div className="relative">
              <select
                value={status}
                onChange={(event) => setFilterWithReset(setStatus, event.target.value as typeof status)}
                className="rk-input appearance-none w-full px-3 py-2.5 pr-8 text-sm"
              >
                <option value="all">All status</option>
                <option value="in_stock">In stock</option>
                <option value="checked_out">Checked out</option>
                <option value="lost">Lost</option>
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#9ca3af]" />
            </div>

            <div className="relative">
              <select
                value={category}
                onChange={(event) => setFilterWithReset(setCategory, event.target.value)}
                className="rk-input appearance-none w-full px-3 py-2.5 pr-8 text-sm"
              >
                <option value="">All categories</option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#9ca3af]" />
            </div>

            <div className="relative">
              <select
                value={location}
                onChange={(event) => setFilterWithReset(setLocation, event.target.value)}
                className="rk-input appearance-none w-full px-3 py-2.5 pr-8 text-sm"
              >
                <option value="">All shelves</option>
                {locations.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#9ca3af]" />
            </div>
          </div>
        </section>

        <section className="rk-surface rounded-[28px] overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-[#f3c6cc] px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-[#1f2937]">Inventory records</h2>
              <p className="text-sm text-[#6b7280]">Each row keeps the linked title, ISBN, assigned shelf, and current status.</p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#fff0f2] px-3 py-1 text-xs font-semibold text-[#9f1027]">
              <MapPin size={13} />
              Shelf-aware feed
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-[#fff8f9]">
                <tr className="border-b border-[#f3c6cc]">
                  {['Title', 'ISBN', 'Category', 'Shelf', 'EPC', 'Status', 'Updated', 'Actions'].map((header) => (
                    <th
                      key={header}
                      className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9f1027]"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, rowIndex) => (
                    <tr key={rowIndex} className="border-b border-[#fdf0f2]">
                      {Array.from({ length: 8 }).map((__, cellIndex) => (
                        <td key={cellIndex} className="px-4 py-4">
                          <div className="h-3.5 w-20 rounded bg-[#f7d8dd] animate-pulse" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-16 text-center text-sm text-[#6b7280]">
                      No inventory records for the current filters.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="border-b border-[#fdf0f2] hover:bg-[#fff8f9] transition-colors">
                      <td className="px-4 py-4 align-top">
                        <div className="max-w-[240px] truncate font-semibold text-[#1f2937]">{item.book?.title ?? '-'}</div>
                        <div className="mt-1 text-xs text-[#6b7280]">
                          {item.book?.author?.trim() || item.book?.publisher?.trim() || 'No metadata'}
                        </div>
                      </td>
                      <td className="px-4 py-4 align-top font-mono text-xs text-[#6b7280]">{item.book?.isbn ?? '-'}</td>
                      <td className="px-4 py-4 align-top text-[#374151]">{item.book?.category ?? '-'}</td>
                      <td className="px-4 py-4 align-top">
                        <span className="inline-flex rounded-full bg-[#fff0f2] px-2.5 py-1 text-xs font-semibold text-[#9f1027]">
                          {item.location?.trim() || 'Unassigned'}
                        </span>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <code className="rounded-lg bg-[#fff5f6] px-2 py-1 text-[11px] text-[#9f1027]">{item.epc_tag}</code>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="px-4 py-4 align-top text-xs text-[#6b7280] whitespace-nowrap">
                        {formatDateTime(item.updated_at)}
                      </td>
                      <td className="px-4 py-4 align-top">
                        <button
                          type="button"
                          onClick={() => beginEdit(item)}
                          className="rk-button-ghost inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                        >
                          <Edit3 size={13} />
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[#f3c6cc] bg-[#fff8f9] px-5 py-3 text-sm text-[#6b7280]">
            <span>{rangeText}</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={page <= 1}
                className="rk-button-ghost rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                Prev
              </button>
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9f1027]">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={page >= totalPages}
                className="rk-button-ghost rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </section>

        {editing && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#1f2937]/45 px-4 py-8">
            <div className="w-full max-w-6xl space-y-5 rounded-[28px] border border-[#f3c6cc] bg-[#fffafa] p-6 shadow-[0_24px_80px_rgba(31,41,55,0.25)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#1f2937]">Manage inventory item</h2>
                  <p className="text-sm text-[#6b7280]">Update the copy, shelf, title metadata, or delete this record from one control panel.</p>
                </div>
                <button type="button" onClick={closeEdit} className="rk-button-ghost rounded-2xl px-4 py-2 text-sm font-semibold">
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="rounded-2xl border border-[#f3c6cc] bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9f1027]">Current title</div>
                  <div className="mt-2 text-sm font-semibold text-[#1f2937]">{editing.title || 'Untitled'}</div>
                </div>
                <div className="rounded-2xl border border-[#f3c6cc] bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9f1027]">ISBN</div>
                  <div className="mt-2 font-mono text-sm text-[#374151]">{editing.isbn || '-'}</div>
                </div>
                <div className="rounded-2xl border border-[#f3c6cc] bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9f1027]">Shelf</div>
                  <div className="mt-2 text-sm font-semibold text-[#374151]">{editing.location || 'Unassigned'}</div>
                </div>
                <div className="rounded-2xl border border-[#f3c6cc] bg-white px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9f1027]">Status</div>
                  <div className="mt-2"><StatusBadge status={editing.status} /></div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-[24px] border border-[#f3c6cc] bg-white p-5 space-y-4 shadow-[0_12px_32px_rgba(200,16,46,0.06)]">
                  <h3 className="text-base font-semibold text-[#1f2937]">Copy and shelf data</h3>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.16em] text-[#9f1027]">EPC tag</label>
                    <input
                      type="text"
                      value={editing.epc_tag}
                      onChange={(event) => setEditing({ ...editing, epc_tag: event.target.value.toUpperCase() })}
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    />
                  </div>

                  <SelectOrAdd
                    label="Location / Shelf"
                    value={editing.location}
                    onChange={(value) => setEditing({ ...editing, location: value === '__other__' ? '' : value })}
                    options={locations}
                    onAddNew={(value) => {
                      addLocation(value);
                      setEditing((prev) => (prev ? { ...prev, location: value } : prev));
                    }}
                    placeholder="Select shelf"
                  />

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.16em] text-[#9f1027]">Status</label>
                    <select
                      value={editing.status}
                      onChange={(event) =>
                        setEditing({
                          ...editing,
                          status: event.target.value as EditState['status'],
                        })
                      }
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    >
                      <option value="in_stock">In stock</option>
                      <option value="checked_out">Checked out</option>
                      <option value="lost">Lost</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => void saveCopy()}
                    disabled={saving}
                    className="rk-button-primary w-full rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-50"
                  >
                    Save copy changes
                  </button>
                </div>

                <div className="rounded-[24px] border border-[#f3c6cc] bg-white p-5 space-y-4 shadow-[0_12px_32px_rgba(200,16,46,0.06)]">
                  <h3 className="text-base font-semibold text-[#1f2937]">Title metadata</h3>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.16em] text-[#9f1027]">Title</label>
                    <input
                      type="text"
                      value={editing.title}
                      onChange={(event) => setEditing({ ...editing, title: event.target.value })}
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={editing.isbn}
                      onChange={(event) => setEditing({ ...editing, isbn: event.target.value })}
                      placeholder="ISBN"
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    />
                    <SelectOrAdd
                      label="Category"
                      value={editing.category}
                      onChange={(value) => setEditing({ ...editing, category: value === '__other__' ? '' : value })}
                      options={categories}
                      onAddNew={(value) => {
                        addCategory(value);
                        setEditing((prev) => (prev ? { ...prev, category: value } : prev));
                      }}
                      placeholder="Select category"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={editing.author}
                      onChange={(event) => setEditing({ ...editing, author: event.target.value })}
                      placeholder="Author"
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    />
                    <input
                      type="text"
                      value={editing.publisher}
                      onChange={(event) => setEditing({ ...editing, publisher: event.target.value })}
                      placeholder="Publisher"
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={editing.edition}
                      onChange={(event) => setEditing({ ...editing, edition: event.target.value })}
                      placeholder="Edition"
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={editing.list_price}
                      onChange={(event) => setEditing({ ...editing, list_price: event.target.value })}
                      placeholder="List price"
                      className="rk-input w-full px-3 py-2.5 text-sm"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void saveTitle()}
                    disabled={saving || !editing.titleId}
                    className="rk-button-primary w-full rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-50"
                  >
                    Save title changes
                  </button>
                </div>
              </div>

              <div className="rounded-[24px] border border-red-200 bg-red-50 p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-red-700">
                  <ShieldAlert size={15} />
                  Safe delete controls
                </div>
                <p className="text-sm text-red-600">
                  Soft delete is the default. Hard delete is for controlled cleanup only and still respects the linked sales safeguards.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void deleteCopy('soft')}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 size={12} />
                    Soft delete copy
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteCopy('hard')}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Hard delete copy
                  </button>
                  {editing.titleId && (
                    <>
                      <button
                        type="button"
                        onClick={() => void deleteTitle('soft')}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 size={12} />
                        Soft delete title
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteTitle('hard')}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Hard delete title
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
