import * as SQLite from 'expo-sqlite';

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

const db = SQLite.openDatabaseSync('calorie-tracker.db');

db.execSync(`
  CREATE TABLE IF NOT EXISTS meals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    grams REAL NOT NULL,
    calories REAL NOT NULL,
    protein REAL NOT NULL,
    carbs REAL NOT NULL,
    fat REAL NOT NULL,
    mealType TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    weight REAL NOT NULL,
    height REAL NOT NULL,
    age REAL NOT NULL,
    sex TEXT NOT NULL,
    activity REAL NOT NULL,
    targetWeight REAL NOT NULL,
    pace REAL NOT NULL
  );
`);

export function getTodayMeals(): StoredMeal[] {
  return db.getAllSync<StoredMeal>(
    'SELECT * FROM meals WHERE date(createdAt) = date(?) ORDER BY id DESC',
    [new Date().toISOString()],
  );
}

export function addMeal(meal: Omit<StoredMeal, 'id'>): StoredMeal {
  const result = db.runSync(
    'INSERT INTO meals (name, grams, calories, protein, carbs, fat, mealType, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [meal.name, meal.grams, meal.calories, meal.protein, meal.carbs, meal.fat, meal.mealType, meal.createdAt],
  );
  return { ...meal, id: result.lastInsertRowId };
}

export function getProfile(): StoredProfile | null {
  return db.getFirstSync<StoredProfile>(
    'SELECT weight, height, age, sex, activity, targetWeight, pace FROM profile WHERE id = 1',
  );
}

export function saveProfile(profile: StoredProfile): void {
  db.runSync(
    `INSERT INTO profile (id, weight, height, age, sex, activity, targetWeight, pace)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       weight=excluded.weight,
       height=excluded.height,
       age=excluded.age,
       sex=excluded.sex,
       activity=excluded.activity,
       targetWeight=excluded.targetWeight,
       pace=excluded.pace`,
    [profile.weight, profile.height, profile.age, profile.sex, profile.activity, profile.targetWeight, profile.pace],
  );
}
