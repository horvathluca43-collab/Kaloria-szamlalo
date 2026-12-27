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

const MEALS_KEY = 'calorie-tracker.meals';
const PROFILE_KEY = 'calorie-tracker.profile';

export function getTodayMeals(): StoredMeal[] {
  const meals = JSON.parse(localStorage.getItem(MEALS_KEY) || '[]') as StoredMeal[];
  const today = new Date().toISOString().slice(0, 10);
  return meals.filter((meal) => meal.createdAt.slice(0, 10) === today);
}

export function addMeal(meal: Omit<StoredMeal, 'id'>): StoredMeal {
  const created = { ...meal, id: Date.now() };
  const meals = JSON.parse(localStorage.getItem(MEALS_KEY) || '[]') as StoredMeal[];
  localStorage.setItem(MEALS_KEY, JSON.stringify([created, ...meals]));
  return created;
}

export function getProfile(): StoredProfile | null {
  const value = localStorage.getItem(PROFILE_KEY);
  return value ? (JSON.parse(value) as StoredProfile) : null;
}

export function saveProfile(profile: StoredProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}
