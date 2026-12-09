import { NextResponse } from 'next/server';
import { getCampus } from '@/lib/campuses/registry';
import {
  EVENTS_INITIAL_PAGE_SIZE,
  fetchSsEventsPage,
} from '@/campuses/shantisarovar/ss-media-data';
import { fetchJbEventsPage } from '@/campuses/jagdamba-bhawan/jb-media-data';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  try {
    const campus = getCampus(params.slug);
    if (!campus) {
      return NextResponse.json({ error: 'Unknown campus' }, { status: 404 });
    }

    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page') || '1', 10);
    const pageSize = parseInt(
      url.searchParams.get('pageSize') || String(EVENTS_INITIAL_PAGE_SIZE),
      10
    );

    const safePage = Math.max(1, page);
    const safePageSize = Math.min(Math.max(1, pageSize), 50);

    let batch;
    if (params.slug === 'shantisarovar') {
      batch = await fetchSsEventsPage(safePage, safePageSize);
    } else if (params.slug === 'jagdamba-bhawan') {
      batch = await fetchJbEventsPage(safePage, safePageSize);
    } else {
      return NextResponse.json({ error: 'Events API not configured' }, { status: 404 });
    }

    return new NextResponse(JSON.stringify(batch), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300',
      },
    });
  } catch (error) {
    console.error('Campus events API failed:', error);
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 });
  }
}
