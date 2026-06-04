import Link from 'next/link';
import {
  Activity,
  BookCopy,
  BookOpen,
  Boxes,
  Download,
  Layers,
  MapPin,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';

import DashboardAutoRefresh from '@/components/dashboard/DashboardAutoRefresh';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import StatusBadge from '@/components/StatusBadge';
import { parseLocation } from '@/lib/location';
import { BookBoxWithMaster, BookCopyWithMaster, Sale } from '@/types';

interface DashboardSummary {
  totalBooks: number;
  totalBoxes: number;
  booksInBoxes: number;
  booksOutsideBoxes: number;
  totalSales: number;
  totalBooksLost: number;
}

interface TrendPoint {
  label: string;
  sales: number;
}

interface ActivityRow {
  id: string;
  type: 'sale' | 'inventory';
  title: string;
  subtitle: string;
  timestamp: string;
  status: string;
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString('en-GB');
}

function MetricCard({
  label,
  value,
  hint,
  accent,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint: string;
  accent: string;
  icon: typeof Boxes;
}) {
  return (
    <div className="rk-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#9f1027]">{label}</p>
          <div className={`mt-3 text-3xl font-bold ${accent}`}>{value}</div>
          <p className="mt-2 text-sm text-[#6b7280]">{hint}</p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#fff0f2] text-[#c8102e]">
          <Icon size={18} />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPageClient({
  copies,
  boxes,
  sales,
  error,
  lastUpdated,
}: {
  copies: BookCopyWithMaster[];
  boxes: BookBoxWithMaster[];
  sales: Sale[];
  error?: string;
  lastUpdated: string;
}) {
  const summary: DashboardSummary = (() => {
    const booksOutsideBoxes = copies.length;
    const booksInBoxes = boxes.reduce((sum, row) => sum + Number(row.quantity ?? 0), 0);
    const totalBooks = booksOutsideBoxes + booksInBoxes;
    const totalBoxes = boxes.length;
    const totalBooksLost = copies.filter((row) => row.status === 'lost').length;
    const totalSales = sales.length;
    return {
      totalBooks,
      totalBoxes,
      booksInBoxes,
      booksOutsideBoxes,
      totalSales,
      totalBooksLost,
    };
  })();
  const checkedOutBooks = copies.filter((row) => row.status === 'checked_out').length;
  const inStockBooks = Math.max(
    summary.totalBooks - checkedOutBooks - summary.totalBooksLost,
    0
  );

  const topCategories = (() => {
    const map = new Map<string, number>();
    for (const row of copies) {
      const key = row.books_master?.category?.trim() || 'Uncategorised';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    for (const row of boxes) {
      const key = row.books_master?.category?.trim() || 'Uncategorised';
      map.set(key, (map.get(key) ?? 0) + Number(row.quantity ?? 0));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  })();

  const topLocations = (() => {
    const map = new Map<string, number>();
    for (const row of copies) {
      const parsed = parseLocation({
        location: row.location,
        locationType: row.location_type,
        locationName: row.location_name,
      });
      const key = parsed.location?.trim() || 'Unassigned';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    for (const row of boxes) {
      const parsed = parseLocation({
        location: row.location,
        locationType: row.location_type,
        locationName: row.location_name,
      });
      const key = parsed.location?.trim() || 'Unassigned';
      map.set(key, (map.get(key) ?? 0) + Number(row.quantity ?? 0));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  })();

  const trend: TrendPoint[] = (() => {
    const today = new Date();
    const buckets = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setHours(0, 0, 0, 0);
      date.setDate(today.getDate() - (6 - index));
      const key = date.toISOString().slice(0, 10);
      return {
        key,
        label: date.toLocaleDateString('en-GB', { weekday: 'short' }),
        sales: 0,
      };
    });

    const map = new Map(buckets.map((item) => [item.key, item]));
    for (const row of sales) {
      const key = row.sold_at.slice(0, 10);
      const bucket = map.get(key);
      if (bucket) {
        bucket.sales += 1;
      }
    }

    return buckets.map(({ label, sales: count }) => ({ label, sales: count }));
  })();

  const activityFeed: ActivityRow[] = (() => {
    const inventoryActivity = copies.slice(0, 8).map((row) => ({
      id: `inventory-${row.id}`,
      type: 'inventory' as const,
      title: row.books_master?.title ?? 'Unknown title',
      subtitle: `${row.epc_tag} ${row.location ? `- ${row.location}` : '- no location assigned'}`,
      timestamp: row.updated_at,
      status: row.status,
    }));

    const salesActivity = sales.slice(0, 8).map((row) => ({
      id: `sale-${row.id}`,
      type: 'sale' as const,
      title: row.title,
      subtitle: `${row.isbn ?? 'No ISBN'} ${row.location ? `- ${row.location}` : ''}`.trim(),
      timestamp: row.sold_at,
      status: 'sold',
    }));

    return [...inventoryActivity, ...salesActivity]
      .sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime())
      .slice(0, 10);
  })();

  const inventoryPreview = copies.slice(0, 10);
  const maxTrendValue = Math.max(1, ...trend.map((item) => item.sales));

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <DashboardAutoRefresh intervalMs={10000} />
      <Navbar />
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <section className="rk-surface rounded-[28px] p-6 lg:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#f3c6cc] bg-[#fff5f6] px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#9f1027]">
                <Activity size={14} />
                Admin Dashboard
              </div>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#1f2937] sm:text-4xl">
                Live AIEC inventory analytics with the same accounts used on mobile.
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6b7280] sm:text-base">
                This web app reads the same book, location, sales, and user records as the mobile app. Location assignments
                applied on the handheld flow surface here automatically, alongside stock health, sales activity, and
                recent inventory changes.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:w-[340px]">
              <div className="rounded-2xl border border-[#f3c6cc] bg-white px-4 py-3 shadow-[0_12px_32px_rgba(200,16,46,0.08)]">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9f1027]">Live refresh</p>
                <p className="mt-2 text-sm text-[#374151]">Last update {new Date(lastUpdated).toLocaleTimeString()}</p>
                <p className="mt-1 text-xs text-[#6b7280]">Server-rendered for stable online access.</p>
              </div>
              <Link
                href="/statistics"
                className="rk-button-primary inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
              >
                <RefreshCw size={16} />
                Refresh now
              </Link>
              <Link
                href="/inventory"
                className="rk-button-ghost inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
              >
                <BookCopy size={16} />
                Open inventory
              </Link>
            </div>
          </div>
        </section>

        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : null}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard
            label="Total Books"
            value={summary.totalBooks}
            hint="Books in boxes plus books outside boxes"
            accent="text-[#1f2937]"
            icon={Boxes}
          />
          <MetricCard
            label="Total Boxes"
            value={summary.totalBoxes}
            hint="Tagged box units in inventory"
            accent="text-[#9f1027]"
            icon={BookOpen}
          />
          <MetricCard
            label="Books In Boxes"
            value={summary.booksInBoxes}
            hint="Quantity represented by tagged boxes"
            accent="text-[#c8102e]"
            icon={Layers}
          />
          <MetricCard
            label="Books Outside Boxes"
            value={summary.booksOutsideBoxes}
            hint="Individual tagged books not stored as boxes"
            accent="text-[#1f2937]"
            icon={BookCopy}
          />
          <MetricCard
            label="Total Sales"
            value={summary.totalSales}
            hint="Recorded sales transactions"
            accent="text-[#c8102e]"
            icon={ShoppingCart}
          />
          <MetricCard
            label="Total Books Lost"
            value={summary.totalBooksLost}
            hint="Books currently marked as lost"
            accent="text-amber-600"
            icon={TrendingUp}
          />
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
          <div className="rk-surface rounded-[28px] p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1f2937]">Sales trend</h2>
                <p className="text-sm text-[#6b7280]">Seven-day activity pulled from the same live sales table.</p>
              </div>
              <div className="rounded-full bg-[#fff0f2] px-3 py-1 text-xs font-semibold text-[#9f1027]">
                {sales.length} total sales
              </div>
            </div>

            <div className="mt-6 grid grid-cols-7 gap-3">
              {trend.map((point) => (
                <div key={point.label} className="flex flex-col items-center gap-3">
                  <div className="flex h-40 w-full items-end rounded-2xl bg-white px-2 py-3 shadow-[inset_0_0_0_1px_rgba(243,198,204,0.85)]">
                    <div
                      className="w-full rounded-xl bg-gradient-to-t from-[#c8102e] via-[#e33b56] to-[#f8c7cf]"
                      style={{ height: `${Math.max(12, (point.sales / maxTrendValue) * 100)}%` }}
                    />
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-semibold text-[#1f2937]">{point.sales}</div>
                    <div className="text-xs text-[#6b7280]">{point.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rk-surface rounded-[28px] p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#1f2937]">Inventory health</h2>
                  <p className="text-sm text-[#6b7280]">Current distribution across active, checked-out, and lost stock.</p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#fff0f2] text-[#c8102e]">
                  <Layers size={18} />
                </div>
              </div>
              <div className="mt-6 overflow-hidden rounded-full bg-[#fde7ea]">
                <div className="flex h-4 w-full">
                  <div
                    className="bg-emerald-500"
                    style={{
                      width: `${summary.totalBooks ? (inStockBooks / summary.totalBooks) * 100 : 0}%`,
                    }}
                  />
                  <div
                    className="bg-amber-500"
                    style={{
                      width: `${summary.totalBooks ? (checkedOutBooks / summary.totalBooks) * 100 : 0}%`,
                    }}
                  />
                  <div
                    className="bg-[#c8102e]"
                    style={{
                      width: `${summary.totalBooks ? (summary.totalBooksLost / summary.totalBooks) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div className="mt-4 grid gap-3 text-sm text-[#374151]">
                <div className="flex items-center justify-between rounded-2xl border border-[#dcfce7] bg-[#f0fdf4] px-3 py-2">
                  <span>In stock</span>
                  <span className="font-semibold text-emerald-700">{inStockBooks}</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-[#fef3c7] bg-[#fffbeb] px-3 py-2">
                  <span>Checked out</span>
                  <span className="font-semibold text-amber-700">{checkedOutBooks}</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-[#f3c6cc] bg-[#fff0f2] px-3 py-2">
                  <span>Lost or missing</span>
                  <span className="font-semibold text-[#9f1027]">{summary.totalBooksLost}</span>
                </div>
              </div>
            </div>

            <div className="rk-surface rounded-[28px] p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#1f2937]">Exports</h2>
                  <p className="text-sm text-[#6b7280]">Direct data exports from the shared live system.</p>
                </div>
                <div className="rounded-full bg-[#fff0f2] px-3 py-1 text-xs font-semibold text-[#9f1027]">Web-safe actions</div>
              </div>
              <div className="mt-5 grid gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    href="/statistics"
                    className="rk-button-ghost inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
                  >
                    <RefreshCw size={16} />
                    Refresh
                  </Link>
                  <Link
                    href="/inventory"
                    className="rk-button-ghost inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
                  >
                    <BookCopy size={16} />
                    Inventory
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <a
                    href="/api/reports/sales-csv"
                    className="rk-button-ghost inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
                  >
                    <Download size={16} />
                    Sales CSV
                  </a>
                  <a
                    href="/api/reports/inventory-csv"
                    className="rk-button-ghost inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold"
                  >
                    <Download size={16} />
                    Inventory CSV
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rk-surface rounded-[28px] p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1f2937]">Location Summary</h2>
                <p className="text-sm text-[#6b7280]">Location assignments update automatically as tags are written on mobile.</p>
              </div>
              <MapPin size={18} className="text-[#c8102e]" />
            </div>
            <div className="mt-5 space-y-3">
              {topLocations.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#f3c6cc] bg-white px-4 py-6 text-sm text-[#6b7280]">
                  No location assignments yet.
                </div>
              ) : (
                topLocations.map(([name, count]) => {
                  const width = summary.totalBooks ? Math.max(8, (count / summary.totalBooks) * 100) : 0;
                  return (
                    <div key={name} className="rounded-2xl border border-[#f3c6cc] bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-[#1f2937]">{name}</span>
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9f1027]">
                          {count} books
                        </span>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#fde7ea]">
                        <div className="h-full rounded-full bg-[#c8102e]" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="rk-surface rounded-[28px] p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1f2937]">Top categories</h2>
                <p className="text-sm text-[#6b7280]">Fast view of the book mix currently stored in the system.</p>
              </div>
              <BookCopy size={18} className="text-[#c8102e]" />
            </div>
            <div className="mt-5 space-y-3">
              {topCategories.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#f3c6cc] bg-white px-4 py-6 text-sm text-[#6b7280]">
                  No category data yet.
                </div>
              ) : (
                topCategories.map(([name, count]) => {
                  const width = summary.totalBooks ? Math.max(8, (count / summary.totalBooks) * 100) : 0;
                  return (
                    <div key={name} className="rounded-2xl border border-[#f3c6cc] bg-white p-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-[#1f2937]">{name}</span>
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9f1027]">
                          {count} books
                        </span>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#fde7ea]">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#c8102e] to-[#f16b82]" style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
          <div className="rk-surface rounded-[28px] p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1f2937]">Live inventory records</h2>
                <p className="text-sm text-[#6b7280]">Titles, ISBNs, shelves, and status pulled directly from the shared inventory tables.</p>
              </div>
              <Link href="/inventory" className="rk-button-primary inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold">
                Open full table
              </Link>
            </div>
            <div className="mt-5 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-[#f3c6cc]">
                    {['Title', 'ISBN', 'Location', 'EPC', 'Status', 'Updated'].map((header) => (
                      <th key={header} className="px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9f1027]">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {inventoryPreview.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-sm text-[#6b7280]">
                        No inventory rows yet.
                      </td>
                    </tr>
                  ) : (
                    inventoryPreview.map((row) => (
                      <tr key={row.id} className="border-b border-[#fdf0f2] align-top">
                        <td className="px-3 py-3">
                          <div className="font-semibold text-[#1f2937]">{row.books_master?.title ?? 'Unknown title'}</div>
                          <div className="mt-1 text-xs text-[#6b7280]">{row.books_master?.category ?? 'No category'}</div>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-[#6b7280]">{row.books_master?.isbn ?? '-'}</td>
                        <td className="px-3 py-3 text-[#374151]">{row.location?.trim() || 'Unassigned'}</td>
                        <td className="px-3 py-3">
                          <code className="rounded-lg bg-[#fff5f6] px-2 py-1 text-[11px] text-[#9f1027]">{row.epc_tag}</code>
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="px-3 py-3 text-xs text-[#6b7280]">{formatDateTime(row.updated_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rk-surface rounded-[28px] p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1f2937]">Recent activity</h2>
                <p className="text-sm text-[#6b7280]">Sales and inventory updates arriving from the same shared system.</p>
              </div>
              <Activity size={18} className="text-[#c8102e]" />
            </div>
            <div className="mt-5 space-y-3">
              {activityFeed.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#f3c6cc] bg-white px-4 py-6 text-sm text-[#6b7280]">
                  No activity yet.
                </div>
              ) : (
                activityFeed.map((item) => (
                  <div key={item.id} className="rounded-2xl border border-[#f3c6cc] bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex h-2.5 w-2.5 rounded-full ${item.type === 'sale' ? 'bg-[#c8102e]' : 'bg-emerald-500'}`} />
                          <span className="truncate text-sm font-semibold text-[#1f2937]">{item.title}</span>
                        </div>
                        <div className="mt-1 text-xs text-[#6b7280]">{item.subtitle}</div>
                        <div className="mt-2 text-[11px] uppercase tracking-[0.18em] text-[#9f1027]">{formatDateTime(item.timestamp)}</div>
                      </div>
                      {item.type === 'sale' ? (
                        <span className="rounded-full bg-[#fff0f2] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9f1027]">
                          Sold
                        </span>
                      ) : (
                        <StatusBadge status={item.status} />
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
