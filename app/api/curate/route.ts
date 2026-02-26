import { NextResponse } from 'next/server';
import { curateTopPicks, type CurationRequest, type CurationResult } from '@/lib/curate-picks';

/**
 * POST /api/curate
 *
 * Accepts a JSON payload of affordable options + requested vibe,
 * applies the curation engine (sound mind validation, vibe alignment,
 * ranking), and returns the top 3 picks.
 *
 * Request body shape:
 * {
 *   "requested_vibe": "Cozy and intimate",
 *   "budget_remaining_after_transport": 18.50,
 *   "affordable_options": [
 *     {
 *       "venue_name": "Cafe Espresso",
 *       "venue_vibe_tags": ["cozy", "quiet", "coffee"],
 *       "combination": [
 *         { "item": "2x Cappuccino", "type": "drink", "price": 6.00 },
 *         { "item": "Shared Red Velvet Cake", "type": "dessert", "price": 8.00 }
 *       ],
 *       "total_cost": 14.00
 *     }
 *   ]
 * }
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.requested_vibe || typeof body.requested_vibe !== 'string') {
      return NextResponse.json(
        { error: 'Missing or invalid "requested_vibe" field.' },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.affordable_options) || body.affordable_options.length === 0) {
      return NextResponse.json(
        { error: 'Missing or empty "affordable_options" array.' },
        { status: 400 }
      );
    }

    // Validate each option has required shape
    for (let i = 0; i < body.affordable_options.length; i++) {
      const opt = body.affordable_options[i];
      if (!opt.venue_name || !Array.isArray(opt.combination) || typeof opt.total_cost !== 'number') {
        return NextResponse.json(
          { error: `Invalid option at index ${i}: must have venue_name, combination[], and total_cost.` },
          { status: 400 }
        );
      }
      if (!Array.isArray(opt.venue_vibe_tags)) {
        opt.venue_vibe_tags = [];
      }
    }

    const curationRequest: CurationRequest = {
      requested_vibe: body.requested_vibe,
      budget_remaining_after_transport: body.budget_remaining_after_transport ?? 0,
      affordable_options: body.affordable_options,
    };

    const result: CurationResult = curateTopPicks(curationRequest, 3);

    return NextResponse.json(result);
  } catch (err: unknown) {
    console.error('[/api/curate] Error:', err);
    return NextResponse.json(
      { error: 'Failed to process curation request.', details: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
