import { NextResponse } from 'next/server';

const restaurants = {
  amanzi: {
    name: "Amanzi Restaurant",
    slug: "amanzi",
    location: "Highlands, Harare",
    address: "158 Enterprise Rd, Highlands, Harare",
    lat: -17.7850,
    lng: 31.0965,
    rating: 4.5,
    priceLevel: "$$$",
    vibe: "Cozy Vibe",
    image: "https://lh3.googleusercontent.com/aida-public/AB6AXuDA14XWo9VfOoglwxgFbvYl0_QdBfooHW470YtTDVcTJt-4X3rl3kUqKveiBQ4YeeYkNSQGqx8DRnVyVutDo9bftATKcHgzJzpEK6AlOW5FC1C9MBc19NUNOpEPVsUWjhvmKaYJyH8tACsLhH9TPA8WBOmVDDjgKJIoqvn-VtfpGwTRhXNl9nGTOlKS0kKYJtmZ78QHjT0uXbHicc2bIJIe3ycAyYKloQTZdSBmBmaT6NI_0vpRrrtndAPYQ64KFZNtTFvLc42W5G0L",
    openHours: "10:00 AM - 10:00 PM",
    contact: "+263 772 123 456",
    menuHighlights: [
      {
        name: "Flame Grilled Chicken & Salad",
        price: 15.00,
        description: "Succulent quarter chicken marinated in peri-peri sauce served with a fresh garden salad.",
        image: "https://lh3.googleusercontent.com/aida-public/AB6AXuAub-DyBQqj4nr0DnIDE3Zxm_f4aXZbiShDIRqPdkKZ8FjINuQu3z4jTQYlsGkmVtKMFPBF2L-gCl7WJ5ipsq9cXTXOJT7ySSHmKuBWScDIr55Qo2CiNNJYIPZ-VoHNnKMMnUehWr34lKIAXqjeRp_qUn52g22jNpdYPznIvCDmmsy_biEkpNjHmBZsZuKE4fGqnoy7uNYwSB7V_0EE5K7Ez3CGy4GO6g9ZtIFbDlrPlADZ04gJDuQOdRXjXqg7un2WS8QK95j8fd1i"
      },
      {
        name: "Sparkling Soft Drink",
        price: 3.00,
        description: "Choice of Coke, Fanta, or Sprite.",
        image: "https://lh3.googleusercontent.com/aida-public/AB6AXuAseMTNXIvRwcvRlrrvP_Bdqm6w3DUp9pT0mVjO1z1gOCXF6GLO_A3ppiRkD8rF7QVwLsV4lHSSjiOFVB4ClvUlUr-CG1R4UBT8i7VYzISNPGeXoDmOptWqf9k1wnP-74nK8FdYV5XoOu64zJ1wDiBtYgYC2R-sci_TaN1aDGoH6rmUeJ8q5g_Sfn3ubGs_T46jV5iI_Bg0vvzzrHrW0y0Du9R2AU8ZvcwXPTn2TSPXGkH5vd-IDpT3mb7r0Ttui-_oyb4tg5ngIxiv"
      }
    ]
  },
  gavas: {
    name: "Gava's Restaurant",
    slug: "gavas",
    location: "Avondale, Harare",
    address: "Belgravia Sports Club, Second Street Ext, Harare",
    lat: -17.8023,
    lng: 31.0387,
    rating: 4.8,
    reviews: "1.2k",
    priceLevel: "$$",
    vibe: "85% Lively",
    vibeDescription: "Afro-Jazz Sundays with a bustling local crowd. Best for groups.",
    image: "https://lh3.googleusercontent.com/aida-public/AB6AXuA7DJIlxOL4IgnFcJLBTIJejlpWbad8l5_9iLOsMMXuj7NQhX5K47Bv6LHkCi5uI16MhX9yl-GrruR-wMgd-Mzn3iuveJqGnWKrlU2E6uIvaJewDclyJuiezQoFYRhfv873BxbcZHAthX1RDxIhjSvUfBOQd_mnVrVt6ukbnUC-B_ODUbs6jq_YXWAsAMvM_CkUtHbcerq2zYbPbyTrX6vUm3n12h1-DRtjVOHU_XtUlFgGG1ymddZv70GMNEWDXr2txCd_dTcO5-Ui",
    menuHighlights: [
      {
        name: "Traditional Beef Stew",
        price: 8.00,
        description: "Served with sadza and leafy greens.",
        type: "Main",
        image: "https://lh3.googleusercontent.com/aida-public/AB6AXuD3Px4o717_Xyv3yHx1Vcs6x8oAGF1eP78gxk5VQ3H8lKkLgC3-1m7QLmLq2EQeFaww95-KDc5HS8n9fIvYzwq8ur-9keAZoKvcHCEA17pOXVyDiT6A26M4NN2J-u6I08DsiKqS2y8n98fs_IJ4fsL250W9nOslkOxg1S-3Zmb4Af2P5HtAdEgEmi6wPaJ92LFk22WuPv2woYDGdFJilLRoZLOKkNJtOj-C-MDajQ3JBHG57nHEO7bUdMD1za_0L9p5TnujPPieRHu6"
      },
      {
        name: "Whole Kariba Bream",
        price: 14.00,
        description: "Grilled to perfection with lemon butter sauce.",
        type: "Main",
        image: "https://lh3.googleusercontent.com/aida-public/AB6AXuC3gXy-1HWU0Z_u1L5RIn1ZNjQXjS8Q3UOCJuZ1TtqQyPhdF9aVwkqsZI0X5yxM2HXlro54DuSn5zS7XRvM_pRH7jnBdJRZzunal5yNrdlPtn7vylcVTlDlqQNGbP_RCE5VixkXF4epE7exRkrac_9s9JgEAh1mh11iqP_Z8MDjRoppN7LboJZZmkytG2Gz7wjDqnmISqOPfdcDu2uxvyuno4K-oyGk2TUH-hTXid4eqWOO3hsPydYMHQl7LZ9rWhoHjHt-X981TN-u"
      },
      {
        name: "Zambezi Lager",
        price: 3.00,
        description: "Ice cold local lager 340ml.",
        type: "Drink",
        image: "https://lh3.googleusercontent.com/aida-public/AB6AXuBhr6GkFPGgg4nX0FvjwnigKkFKewSv-V55arBtFAXPdeDLdC7t-21R8PYPk821yklV_Y-tyQFFBDBZDzNJSiVxCdJaUmsmkcSK0SMY6AcFcp9pLoTw9wGYYdZHKRFKhojq-RhLHi-d4U_Zv25f5ntJNNNrkBNV_S1FLJBznns19nWFP9BZcU_NgDXGQNEQg0Z_JIpYunp6ifC7gIBsnsXjTf0itujRvpSnxixcXtG2furzeRa-sJVHLIEgoD5e7aXjftjwdMXuQUnI"
      }
    ]
  },
  victoria22: {
    name: "Victoria 22",
    slug: "victoria22",
    location: "Newlands, Harare",
    address: "22 Victoria Dr, Newlands, Harare",
    lat: -17.8055,
    lng: 31.0822,
    rating: 4.7,
    reviews: "850",
    priceLevel: "$$$$",
    vibe: "Upscale & Romantic",
    vibeDescription: "Fine dining in a beautiful colonial house. Perfect for special occasions.",
    image: "https://picsum.photos/800/600?random=11",
    openHours: "12:00 PM - 10:00 PM (Closed Sundays)",
    contact: "+263 24 2776429",
    menuHighlights: [
      { name: "Beef Wellington", price: 35.00, description: "Classic beef wellington with truffle mash.", type: "Main", image: "https://picsum.photos/200/200?random=12" },
      { name: "Seafood Platter", price: 45.00, description: "Fresh prawns, calamari, and line fish.", type: "Main", image: "https://picsum.photos/200/200?random=13" },
      { name: "Chocolate Fondant", price: 12.00, description: "Warm chocolate cake with vanilla bean ice cream.", type: "Dessert", image: "https://picsum.photos/200/200?random=14" }
    ]
  },
  queenofhearts: {
    name: "Queen of Hearts",
    slug: "queenofhearts",
    location: "Highlands, Harare",
    address: "1 Hurworth Rd, Highlands, Harare",
    lat: -17.7944,
    lng: 31.0933,
    rating: 4.6,
    reviews: "2.1k",
    priceLevel: "$$",
    vibe: "Trendy & Vibrant",
    vibeDescription: "Outdoor cafe and restaurant with artisan shops. Great for brunch and lunch.",
    image: "https://picsum.photos/800/600?random=15",
    openHours: "8:00 AM - 4:30 PM",
    contact: "+263 77 193 3318",
    menuHighlights: [
      { name: "Smashed Avo Toast", price: 12.00, description: "Sourdough, poached eggs, feta, and cherry tomatoes.", type: "Breakfast", image: "https://picsum.photos/200/200?random=16" },
      { name: "QOH Burger", price: 16.00, description: "Gourmet beef patty, bacon, cheese, and rustic fries.", type: "Main", image: "https://picsum.photos/200/200?random=17" },
      { name: "Artisan Cappuccino", price: 4.00, description: "Locally roasted coffee beans.", type: "Drink", image: "https://picsum.photos/200/200?random=18" }
    ]
  },
  coimbra: {
    name: "Coimbra",
    slug: "coimbra",
    location: "Avenues, Harare",
    address: "61 Selous Ave, Harare",
    lat: -17.8222,
    lng: 31.0533,
    rating: 4.5,
    reviews: "1.5k",
    priceLevel: "$$",
    vibe: "Casual & Authentic",
    vibeDescription: "Legendary Portuguese restaurant famous for its half-chicken and chips.",
    image: "https://picsum.photos/800/600?random=19",
    openHours: "12:00 PM - 9:30 PM (Closed Sundays)",
    contact: "+263 24 2700237",
    menuHighlights: [
      { name: "Half Chicken & Chips", price: 14.00, description: "Famous peri-peri grilled chicken.", type: "Main", image: "https://picsum.photos/200/200?random=20" },
      { name: "Giblets", price: 7.00, description: "Portuguese style spicy chicken giblets.", type: "Starter", image: "https://picsum.photos/200/200?random=21" },
      { name: "Prego Roll", price: 9.00, description: "Tender beef steak in a fresh Portuguese roll.", type: "Main", image: "https://picsum.photos/200/200?random=22" }
    ]
  },
  mukuvisi: {
    name: "Mukuvisi Woodlands",
    slug: "mukuvisi",
    location: "Hillside, Harare",
    address: "Glenara Ave S, Harare",
    lat: -17.8388,
    lng: 31.0888,
    rating: 4.4,
    reviews: "950",
    priceLevel: "$",
    vibe: "Nature & Relaxing",
    vibeDescription: "Nature reserve offering horseback safaris, walking trails, and a coffee shop.",
    image: "https://picsum.photos/800/600?random=23",
    openHours: "8:00 AM - 5:00 PM",
    contact: "+263 24 2747154",
    menuHighlights: [
      { name: "Horseback Safari", price: 25.00, description: "1-hour guided horseback ride through the game park.", type: "Activity", image: "https://picsum.photos/200/200?random=24" },
      { name: "Entry Fee (Adult)", price: 5.00, description: "Access to the viewing platform and walking trails.", type: "Activity", image: "https://picsum.photos/200/200?random=25" },
      { name: "Coffee Shop Toasty", price: 6.00, description: "Cheese and tomato toasted sandwich.", type: "Food", image: "https://picsum.photos/200/200?random=26" }
    ]
  }
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const restaurant = restaurants[slug as keyof typeof restaurants];

  if (!restaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  return NextResponse.json(restaurant);
}
