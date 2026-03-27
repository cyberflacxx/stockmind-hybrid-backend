import { NextRequest, NextResponse } from 'next/server';

import { buildCsv } from '@/lib/server/reference-data';
import { createAdminClient } from '@/lib/server/supabase-admin';

export const runtime = 'nodejs';

const MAX_ROWS = 5000;

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const q = (params.get('q') ?? '').trim().toLowerCase();
    const status = (params.get('status') ?? 'all').trim().toLowerCase();
    const category = (params.get('category') ?? '').trim().toLowerCase();
    const location = (params.get('location') ?? '').trim().toLowerCase();

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('book_copies')
      .select(
        'id, epc_tag, location, status, date_added, updated_at, books_master(id, title, isbn, category, author, publisher, edition, list_price)'
      )
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(MAX_ROWS);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = (data ?? []).map((row) => {
      const master = Array.isArray(row.books_master) ? row.books_master[0] : row.books_master;
      return {
        epc_tag: row.epc_tag,
        location: row.location,
        status: row.status,
        date_added: row.date_added,
        updated_at: row.updated_at,
        title: master?.title ?? '',
        isbn: master?.isbn ?? '',
        category: master?.category ?? '',
        author: master?.author ?? '',
        publisher: master?.publisher ?? '',
        edition: master?.edition ?? '',
        list_price: master?.list_price ?? '',
      };
    });

    const filtered = rows.filter((row) => {
      if (status !== 'all' && asString(row.status).toLowerCase() !== status) {
        return false;
      }
      if (category && asString(row.category).toLowerCase() !== category) {
        return false;
      }
      if (location && asString(row.location).toLowerCase() !== location) {
        return false;
      }
      if (!q) {
        return true;
      }
      const haystack = [
        row.epc_tag,
        row.location,
        row.status,
        row.title,
        row.isbn,
        row.category,
        row.author,
        row.publisher,
        row.edition,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const csv = buildCsv(
      [
        'EPC Tag',
        'Title',
        'ISBN',
        'Category',
        'Author',
        'Publisher',
        'Edition',
        'List Price',
        'Location',
        'Status',
        'Date Added (Date & Time)',
        'Last Updated (Date & Time)',
      ],
      filtered.map((row) => [
        row.epc_tag,
        row.title,
        row.isbn,
        row.category,
        row.author,
        row.publisher,
        row.edition,
        row.list_price,
        row.location,
        row.status,
        row.date_added,
        row.updated_at,
      ])
    );

    const datePart = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="stockmind-inventory-${datePart}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to export inventory CSV.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
