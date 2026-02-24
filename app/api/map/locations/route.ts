import { NextResponse } from 'next/server';
import { getMapLocations } from '@/lib/restaurants';

export async function GET() {
  const locations = getMapLocations();
  return NextResponse.json(locations);
}
