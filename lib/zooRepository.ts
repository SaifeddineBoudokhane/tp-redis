import { randomUUID } from "crypto";
import { getRedisClient } from "./redis";

/**
 * Redis-backed repository that demonstrates core data structures:
 * - List (`zoo:animals:list`) keeps insertion order for dashboard browsing.
 * - Hash per animal (`zoo:animals:<id>`) stores structured attributes.
 * - Sorted set (`zoo:animals:ages`) enforces unique names and ranks by age score.
 * - Set (`zoo:species`) tracks available species without duplicates.
 */
const ANIMAL_LIST_KEY = "zoo:animals:list";
const ANIMAL_HASH_PREFIX = "zoo:animals:";
const ANIMAL_AGE_ZSET_KEY = "zoo:animals:ages";
const SPECIES_SET_KEY = "zoo:species";

export interface AnimalInput {
  name: string;
  species: string;
  ageInMonths: number;
}

export interface StoredAnimal extends AnimalInput {
  id: string;
}

function normalizeSpeciesName(name: string): string {
  return name.trim().toLowerCase();
}

function normalizeInput(input: AnimalInput): AnimalInput {
  return {
    name: input.name.trim(),
    species: normalizeSpeciesName(input.species),
    ageInMonths: input.ageInMonths,
  };
}

function hashKeyFor(id: string) {
  return `${ANIMAL_HASH_PREFIX}${id}`;
}

/**
 * Store a new animal across Redis structures while maintaining data integrity.
 */
export async function addAnimal(input: AnimalInput): Promise<StoredAnimal> {
  const normalized = normalizeInput(input);

  if (!normalized.name || !normalized.species || !Number.isFinite(normalized.ageInMonths)) {
    throw new Error("Invalid animal payload.");
  }

  const age = Math.max(0, Math.round(normalized.ageInMonths));
  const animal: StoredAnimal = {
    ...normalized,
    ageInMonths: age,
    id: randomUUID(),
  };

  const client = await getRedisClient();
  const payload = JSON.stringify(animal);

  let zsetAdded = false;

  const speciesExists = (await client.sIsMember(SPECIES_SET_KEY, animal.species)) === 1;

  if (!speciesExists) {
    throw new Error(`Species "${animal.species}" is not registered.`);
  }

  try {
    const added = await client.zAdd(
      ANIMAL_AGE_ZSET_KEY,
      [{ score: age, value: animal.name }],
      { NX: true },
    );

    if (added === 0) {
      throw new Error(`An animal named "${animal.name}" already exists.`);
    }

    zsetAdded = true;

    await client
      .multi()
      .rPush(ANIMAL_LIST_KEY, payload)
      .hSet(hashKeyFor(animal.id), {
        id: animal.id,
        name: animal.name,
        species: animal.species,
        ageInMonths: age.toString(),
      })
      .exec();

    return animal;
  } catch (error) {
    if (zsetAdded) {
      await client.zRem(ANIMAL_AGE_ZSET_KEY, animal.name).catch((cleanupError) => {
        console.error("Failed to revert sorted set entry", cleanupError);
      });
    }
    throw error;
  }
}

/**
 * Read animals in their raw Redis list order, filtering out malformed entries.
 */
export async function listAnimals(): Promise<StoredAnimal[]> {
  const client = await getRedisClient();
  const entries = await client.lRange(ANIMAL_LIST_KEY, 0, -1);

  const seen = new Set<string>();
  const animals: StoredAnimal[] = [];

  for (const entry of entries) {
    try {
      const parsed = JSON.parse(entry) as StoredAnimal;
      if (
        typeof parsed?.id === "string" &&
        typeof parsed?.name === "string" &&
        typeof parsed?.species === "string" &&
        typeof parsed?.ageInMonths === "number"
      ) {
        const trimmedId = parsed.id.trim();
        const trimmedName = parsed.name.trim();

        if (!trimmedId || !trimmedName) {
          continue;
        }

        if (!seen.has(trimmedId)) {
          animals.push({ ...parsed, id: trimmedId, name: trimmedName });
          seen.add(trimmedId);
        }
      }
    } catch (error) {
      console.warn("Invalid entry in animals list", error);
    }
  }

  return animals;
}

/**
 * Project the sorted set leaderboard into full animal records when possible.
 */
export async function listAnimalsByAge(): Promise<StoredAnimal[]> {
  const client = await getRedisClient();
  const [animals, leaderboard] = await Promise.all([
    listAnimals(),
    client.zRangeWithScores(ANIMAL_AGE_ZSET_KEY, 0, -1),
  ]);

  const animalsByName = new Map(animals.map((animal) => [animal.name, animal]));
  const ordered: StoredAnimal[] = [];

  for (const entry of leaderboard) {
    const match = animalsByName.get(entry.value);
    if (match) {
      ordered.push(match);
      continue;
    }

    // Bubble up stray sorted-set entries so they can be cleaned up manually.
    ordered.push({
      id: entry.value,
      name: entry.value,
      species: "(missing)",
      ageInMonths: Math.round(entry.score),
    });
  }

  return ordered;
}

/**
 * Delete an animal from Redis, removing it from the list, hash, and sorted set.
 */
export async function removeAnimal(id: string): Promise<boolean> {
  const trimmedId = id.trim();

  if (!trimmedId) {
    throw new Error("Provide an animal id.");
  }

  const client = await getRedisClient();
  const hashKey = hashKeyFor(trimmedId);
  const data = await client.hGetAll(hashKey);

  if (!data.id) {
    return false;
  }

  const stored: StoredAnimal = {
    id: data.id,
    name: data.name ?? "",
    species: data.species ?? "",
    ageInMonths: Number.parseInt(data.ageInMonths ?? "0", 10) || 0,
  };

  const listEntries = await client.lRange(ANIMAL_LIST_KEY, 0, -1);
  const serializedListEntry = listEntries.find((entry) => {
    try {
      const parsed = JSON.parse(entry) as StoredAnimal;
      return parsed.id === stored.id;
    } catch {
      return false;
    }
  });

  let listRemoved = 0;

  if (serializedListEntry) {
    listRemoved = await client.lRem(ANIMAL_LIST_KEY, 0, serializedListEntry);
  }

  const [zsetRemoved, hashRemoved] = await Promise.all([
    client.zRem(ANIMAL_AGE_ZSET_KEY, stored.name),
    client.del(hashKey),
  ]);

  return listRemoved > 0 || zsetRemoved > 0 || hashRemoved > 0;
}

export async function getAnimal(id: string): Promise<StoredAnimal | null> {
  const client = await getRedisClient();
  const data = await client.hGetAll(hashKeyFor(id));

  if (!data.id) {
    return null;
  }

  return {
    id: data.id,
    name: data.name ?? "",
    species: data.species ?? "",
    ageInMonths: Number.parseInt(data.ageInMonths ?? "0", 10) || 0,
  };
}

export async function addSpeciesType(name: string): Promise<string> {
  const normalized = normalizeSpeciesName(name);

  if (!normalized) {
    throw new Error("Provide a species name.");
  }

  const client = await getRedisClient();
  const added = await client.sAdd(SPECIES_SET_KEY, normalized);

  if (added === 0) {
    throw new Error(`Species "${normalized}" already exists.`);
  }

  return normalized;
}

export async function listSpeciesTypes(): Promise<string[]> {
  const client = await getRedisClient();
  const members = await client.sMembers(SPECIES_SET_KEY);
  return members.sort((a, b) => a.localeCompare(b));
}
