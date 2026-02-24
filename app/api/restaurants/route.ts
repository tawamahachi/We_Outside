import { NextResponse } from 'next/server';
import { getAllRestaurants } from '@/lib/restaurants';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  let restaurants = getAllRestaurants();

  // Optional query filters
  const vibe = searchParams.get('vibe');
  const maxBudget = searchParams.get('maxBudget');
  const search = searchParams.get('q');

  if (vibe) {
    restaurants = restaurants.filter(r => r.vibes.includes(vibe));
  }
  if (maxBudget) {
    const budget = parseInt(maxBudget, 10);
    restaurants = restaurants.filter(r => r.costPerPerson <= budget);
  }
  if (search) {
    const q = search.toLowerCase();
    restaurants = restaurants.filter(r =>
      r.name.toLowerCase().includes(q) ||
      r.location.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    );
  }

  return NextResponse.json(restaurants);
}
