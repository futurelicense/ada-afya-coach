import { supabase } from "./supabase";

export interface Food {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

/** Bundled copy of the web app's food list, used when the database is unreachable. */
const BUNDLED: Food[] = [
  {
    "name": "Jollof Rice",
    "calories": 350,
    "protein": 8,
    "carbs": 55,
    "fats": 12
  },
  {
    "name": "Egusi Soup",
    "calories": 420,
    "protein": 22,
    "carbs": 12,
    "fats": 35
  },
  {
    "name": "Efo Riro",
    "calories": 380,
    "protein": 18,
    "carbs": 8,
    "fats": 32
  },
  {
    "name": "Amala",
    "calories": 280,
    "protein": 3,
    "carbs": 68,
    "fats": 1
  },
  {
    "name": "Fufu",
    "calories": 330,
    "protein": 2,
    "carbs": 80,
    "fats": 0.5
  },
  {
    "name": "Moi Moi",
    "calories": 180,
    "protein": 12,
    "carbs": 22,
    "fats": 6
  },
  {
    "name": "Akara",
    "calories": 220,
    "protein": 10,
    "carbs": 18,
    "fats": 14
  },
  {
    "name": "Suya",
    "calories": 320,
    "protein": 28,
    "carbs": 8,
    "fats": 20
  },
  {
    "name": "Pounded Yam",
    "calories": 310,
    "protein": 4,
    "carbs": 72,
    "fats": 0.5
  },
  {
    "name": "Nigerian Fried Rice",
    "calories": 380,
    "protein": 10,
    "carbs": 52,
    "fats": 15
  },
  {
    "name": "Ogbono Soup",
    "calories": 360,
    "protein": 18,
    "carbs": 10,
    "fats": 28
  },
  {
    "name": "Pepper Soup",
    "calories": 250,
    "protein": 25,
    "carbs": 8,
    "fats": 14
  },
  {
    "name": "Ewa Agoyin",
    "calories": 340,
    "protein": 14,
    "carbs": 42,
    "fats": 14
  },
  {
    "name": "Puff Puff",
    "calories": 280,
    "protein": 4,
    "carbs": 38,
    "fats": 12
  },
  {
    "name": "Zobo Drink",
    "calories": 45,
    "protein": 0,
    "carbs": 12,
    "fats": 0
  },
  {
    "name": "Chin Chin",
    "calories": 450,
    "protein": 6,
    "carbs": 52,
    "fats": 24
  },
  {
    "name": "Kunu",
    "calories": 120,
    "protein": 3,
    "carbs": 26,
    "fats": 1
  },
  {
    "name": "Banga Soup",
    "calories": 450,
    "protein": 20,
    "carbs": 15,
    "fats": 38
  },
  {
    "name": "Okra Soup",
    "calories": 220,
    "protein": 16,
    "carbs": 12,
    "fats": 14
  },
  {
    "name": "Fried Plantain",
    "calories": 250,
    "protein": 2,
    "carbs": 45,
    "fats": 8
  },
  {
    "name": "Garri (Eba)",
    "calories": 360,
    "protein": 1,
    "carbs": 88,
    "fats": 0.5
  }
];

let cache: Food[] | null = null;

/** The shared Nigerian food catalog. The database is preferred. */
export async function loadFoods(): Promise<Food[]> {
  if (cache) return cache;
  const { data, error } = await supabase
    .from("nigerian_foods")
    .select("name, calories, protein_g, carbs_g, fats_g")
    .order("name");
  if (error || !data?.length) {
    cache = BUNDLED;
  } else {
    cache = data.map((r: any) => ({
      name: r.name,
      calories: Math.round(Number(r.calories) || 0),
      protein: Math.round(Number(r.protein_g) || 0),
      carbs: Math.round(Number(r.carbs_g) || 0),
      fats: Math.round(Number(r.fats_g) || 0),
    }));
  }
  return cache;
}
