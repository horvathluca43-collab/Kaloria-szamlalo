export type StoredMeal = {
  id: number;
  name: string;
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  mealType: string;
  createdAt: string;
};

export type StoredProfile = {
  weight: number;
  height: number;
  age: number;
  sex: 'male' | 'female';
  activity: number;
  targetWeight: number;
  pace: number;
};

export function getTodayMeals(): StoredMeal[] {
  return [];
}

export function addMeal(meal: Omit<StoredMeal, 'id'>): StoredMeal {
  return { ...meal, id: Date.now() };
}

export function getProfile(): StoredProfile | null {
  return null;
}

export function saveProfile(_profile: StoredProfile): void {}
