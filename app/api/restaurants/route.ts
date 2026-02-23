import { NextResponse } from 'next/server';

const restaurants = [
  {
    id: "gavas",
    name: "Gava's Restaurant",
    slug: "gavas",
    location: "Belgravia Sports Club",
    description: "Traditional Cuisine",
    rating: 4.8,
    priceLevel: "$$",
    costPerPerson: 20,
    vibes: ["Casual", "Lively", "Outdoor"],
    image: "https://lh3.googleusercontent.com/aida-public/AB6AXuBoYoAdz6WqM8A1sXVxKJYF4i8Mtjwyt6eJkY0MLzy5z5s8N8FfitcdE7kgVDWQC7obTLAcBU0yBneCQYLDGyYHohof6kgFmlARBWgea2cBdOuJIlNIcZ-OynfkQYNsZ6dIo6cEJ3JZzZ-4ZXNGA7mul9ahr6eVTAIh9oIqOkesYe05p1CdABbkJ_NU77an7ZY96YQFJWiSecFBRRxgF5BFZmksy3luGXg0xebbHvidaLTt4JA98Mt9Ai_P3SIgPqRYpIJSxlggbeZY",
    trending: true,
    estimatedTaxi: 5
  },
  {
    id: "amanzi",
    name: "Amanzi Restaurant",
    slug: "amanzi",
    location: "Highlands",
    description: "Garden Cafe & Bar",
    rating: 4.6,
    priceLevel: "$$$",
    costPerPerson: 45,
    vibes: ["Cozy", "Outdoor", "Date Night", "Live Music"],
    image: "https://lh3.googleusercontent.com/aida-public/AB6AXuCAfn_vMH44Z5zZXUd-raVUQ208J1Qm3aHpolegx_6z9SZFsyB3yKuulox8kfWah7OHCGushFBBW5edwK0rTXiZWm-CKzjoquTZ--QyFYwiicrL1YI01krxJ7OI0Z08BSgPHzNl5KYz_dBGicM1UAwl93m8stcSOvJAbIS2IQZnAR-nRs5mx6G781sCNRoJe4FcQk-RxF9rINM2_qG7L7A38vejxKeuIz5uu6F3t6vgHb5j0-2yrDHi1kmaruIRWlXq5kqUEpnK-CQF",
    trending: false,
    estimatedTaxi: 8
  },
  {
    id: "victoria22",
    name: "Victoria 22",
    slug: "victoria22",
    location: "Newlands",
    description: "Fine Dining",
    rating: 4.7,
    priceLevel: "$$$$",
    costPerPerson: 80,
    vibes: ["Fine Dining", "Date Night", "Cozy"],
    image: "https://picsum.photos/800/600?random=11",
    trending: false,
    estimatedTaxi: 4
  },
  {
    id: "queenofhearts",
    name: "Queen of Hearts",
    slug: "queenofhearts",
    location: "Highlands",
    description: "Cafe & Artisan Shops",
    rating: 4.6,
    priceLevel: "$$",
    costPerPerson: 25,
    vibes: ["Cozy", "Outdoor", "Casual"],
    image: "https://picsum.photos/800/600?random=15",
    trending: false,
    estimatedTaxi: 6
  },
  {
    id: "coimbra",
    name: "Coimbra",
    slug: "coimbra",
    location: "Avenues",
    description: "Portuguese Cuisine",
    rating: 4.5,
    priceLevel: "$$",
    costPerPerson: 30,
    vibes: ["Lively", "Casual", "Trendy"],
    image: "https://picsum.photos/800/600?random=19",
    trending: false,
    estimatedTaxi: 3
  },
  {
    id: "mukuvisi",
    name: "Mukuvisi Woodlands",
    slug: "mukuvisi",
    location: "Hillside",
    description: "Nature & Activities",
    rating: 4.4,
    priceLevel: "$",
    costPerPerson: 10,
    vibes: ["Outdoor", "Casual"],
    image: "https://picsum.photos/800/600?random=23",
    trending: false,
    estimatedTaxi: 7
  }
];

export async function GET() {
  return NextResponse.json(restaurants);
}
