'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";

type Animal = {
  id: string;
  name: string;
  species: string;
  ageInMonths: number;
};

type FormState = {
  name: string;
  species: string;
  ageInMonths: string;
};

type StatusMessage = {
  type: "success" | "error";
  message: string;
};

function toTitleCase(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof payload?.error === "string"
        ? payload.error
        : typeof payload?.message === "string"
          ? payload.message
          : "Request failed.";
    throw new Error(message);
  }

  return payload as T;
}

export default function HomePage() {
  const [form, setForm] = useState<FormState>({ name: "", species: "", ageInMonths: "" });
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [animalsByAge, setAnimalsByAge] = useState<Animal[]>([]);
  const [species, setSpecies] = useState<string[]>([]);
  const [speciesInput, setSpeciesInput] = useState("");
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [speciesStatus, setSpeciesStatus] = useState<StatusMessage | null>(null);
  const [loading, setLoading] = useState(false);
  const [creatingSpecies, setCreatingSpecies] = useState(false);
  const [activeTab, setActiveTab] = useState<"leaderboard" | "list">("leaderboard");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadSpecies = useCallback(async () => {
    try {
      const data = await requestJson<{ species: string[] }>("/api/species");
      const list = (data.species ?? []).sort((a, b) => a.localeCompare(b));
      setSpecies(list);
      setForm((prev) => {
        if (list.length === 0) {
          return { ...prev, species: "" };
        }
        if (!prev.species || !list.includes(prev.species)) {
          return { ...prev, species: list[0] };
        }
        return prev;
      });
    } catch (error) {
      console.error(error);
      setSpeciesStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Unable to read species.",
      });
    }
  }, []);

  const loadAnimals = useCallback(async () => {
    try {
      const data = await requestJson<{ animals: Animal[]; animalsByAge: Animal[] }>(
        "/api/animals",
      );
      setAnimals(data.animals ?? []);
      setAnimalsByAge(data.animalsByAge ?? []);
    } catch (error) {
      console.error(error);
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Unable to read animals.",
      });
      setAnimals([]);
      setAnimalsByAge([]);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await loadSpecies();
      await loadAnimals();
    })();
  }, [loadAnimals, loadSpecies]);

  const handleChange = (field: keyof FormState) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
  };

  const handleSpeciesSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, species: event.target.value }));
  };

  const handleSpeciesInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    setSpeciesInput(event.target.value.toLowerCase());
  };

  const handleSpeciesSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = speciesInput.trim();

    if (!normalized) {
      setSpeciesStatus({ type: "error", message: "Provide a species name." });
      return;
    }

    setCreatingSpecies(true);
    setSpeciesStatus(null);

    try {
      await requestJson("/api/species", {
        method: "POST",
        body: JSON.stringify({ species: normalized }),
      });

      setSpeciesInput("");
      await loadSpecies();
      setSpeciesStatus({ type: "success", message: "Species added to Redis set." });
    } catch (error) {
      console.error(error);
      setSpeciesStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Unable to add species.",
      });
    } finally {
      setCreatingSpecies(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!form.species) {
      setStatus({
        type: "error",
        message: "Add a species before registering animals.",
      });
      return;
    }

    setLoading(true);
    setStatus(null);

    try {
      const payload = {
        name: form.name,
        species: form.species,
        ageInMonths: Number(form.ageInMonths),
      };

      await requestJson("/api/animals", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setForm({ name: "", species: species[0] ?? "", ageInMonths: "" });
      await loadAnimals();
      setStatus({ type: "success", message: "Animal saved to Redis." });
    } catch (error) {
      console.error(error);
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Unable to save animal.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!id || id.trim().length === 0) {
      setStatus({ type: "error", message: "Missing animal id." });
      return;
    }

    setDeletingId(id);
    setStatus(null);

    try {
      await requestJson(`/api/animals/${id}`, {
        method: "DELETE",
      });

      await loadAnimals();
      setStatus({ type: "success", message: "Animal removed from Redis." });
    } catch (error) {
      console.error(error);
      setStatus({
        type: "error",
        message: error instanceof Error ? error.message : "Unable to delete animal.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-8 px-6">
        <header className="space-y-2 text-center text-slate-100 sm:text-left">
          <h1 className="text-3xl font-bold text-slate-100">Redis Animal Registry</h1>
          <p className="text-sm text-slate-400">
            Add zoo animals with their name, species, and age in months. Animals live in a Redis
            list and hash per id, while species are stored in a Redis set and ages are tracked in a
            sorted set for uniqueness.
          </p>
        </header>

        <section className="rounded-lg border border-slate-800 bg-slate-900 p-6 shadow-lg">
          <h2 className="text-lg font-semibold text-slate-100">Manage species types</h2>
          <p className="text-sm text-slate-400">
            Species names are normalized to lowercase, trimmed, and stored in a Redis set to keep
            the zoo catalogue unique.
          </p>

          <form onSubmit={handleSpeciesSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 shadow-sm focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              placeholder="red panda"
              value={speciesInput}
              onChange={handleSpeciesInputChange}
              required
            />
            <button
              type="submit"
              className="w-full rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:ring-offset-2 focus:ring-offset-slate-900 sm:w-auto"
              disabled={creatingSpecies || speciesInput.trim().length === 0}
            >
              {creatingSpecies ? "Saving..." : "Add species"}
            </button>
          </form>

          {speciesStatus ? (
            <p
              className={`mt-4 rounded-md border px-4 py-2 text-sm ${
                speciesStatus.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {speciesStatus.message}
            </p>
          ) : null}

          {species.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              No species registered yet. Add a species above to unlock the animal form.
            </p>
          ) : (
            <ul className="mt-4 flex flex-wrap gap-2">
              {species.map((value) => (
                <li
                  key={value}
                  className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium uppercase tracking-wide text-slate-200"
                >
                  {toTitleCase(value)}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-800 bg-slate-900 p-6 shadow-lg">
          <h2 className="text-lg font-semibold text-slate-100">Add a new animal</h2>
          <p className="text-sm text-slate-400">
            Save a new resident using the species catalogue above. Each animal writes to a Redis
            list, hash, and the age leaderboard sorted set.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <input
              className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 shadow-sm focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              placeholder="Name (e.g. Kira)"
              value={form.name}
              onChange={handleChange("name")}
              required
            />
            <select
              className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 shadow-sm focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              value={form.species}
              onChange={handleSpeciesSelect}
              disabled={species.length === 0}
              required
            >
              {species.map((value) => (
                <option key={value} value={value}>
                  {toTitleCase(value)}
                </option>
              ))}
            </select>
            <input
              className="w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 shadow-sm focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 sm:col-span-2"
              placeholder="Age in months (e.g. 18)"
              value={form.ageInMonths}
              onChange={handleChange("ageInMonths")}
              type="number"
              min="0"
              required
            />
            <button
              type="submit"
              className="w-full rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:ring-offset-2 focus:ring-offset-slate-900 sm:w-auto"
              disabled={loading || species.length === 0}
            >
              {loading ? "Saving..." : "Save animal"}
            </button>
          </form>

          {status ? (
            <p
              className={`mt-4 rounded-md border px-4 py-2 text-sm ${
                status.type === "success"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {status.message}
            </p>
          ) : null}
        </section>

        <section className="rounded-lg border border-slate-800 bg-slate-900 p-6 shadow-lg">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">Browse animals</h2>
              <p className="text-sm text-slate-400">
                Toggle between the sorted set leaderboard and the raw Redis list order.
              </p>
            </div>
            <div className="flex rounded-md bg-slate-800 p-1 text-sm font-medium text-slate-200">
              <button
                type="button"
                className={`rounded-md px-4 py-2 transition ${
                  activeTab === "leaderboard"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-slate-100"
                }`}
                onClick={() => setActiveTab("leaderboard")}
              >
                Age leaderboard
              </button>
              <button
                type="button"
                className={`rounded-md px-4 py-2 transition ${
                  activeTab === "list"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-slate-100"
                }`}
                onClick={() => setActiveTab("list")}
              >
                List order
              </button>
            </div>
          </div>

          <div className="mt-6">
            {activeTab === "leaderboard" ? (
              <>
                <p className="text-sm text-slate-400">
                  Ordered by Redis zset score so the youngest appear first. Unique names come from
                  the sorted set constraint.
                </p>
                {animalsByAge.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-400">
                    No ranked animals yet. Add a resident to populate the sorted set.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-800 text-left text-sm text-slate-200">
                      <thead className="bg-slate-800 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Rank</th>
                          <th className="px-3 py-2 font-semibold">Name</th>
                          <th className="px-3 py-2 font-semibold">Species</th>
                          <th className="px-3 py-2 font-semibold">Age (months)</th>
                          <th className="px-3 py-2 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {animalsByAge.map((animal, index) => (
                          <tr key={animal.id} className="hover:bg-slate-800/60">
                            <td className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                              #{index + 1}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-100">{animal.name}</td>
                            <td className="px-3 py-2">{toTitleCase(animal.species)}</td>
                            <td className="px-3 py-2">{animal.ageInMonths}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                                onClick={() => void handleDelete(animal.id)}
                                disabled={
                                  !animal.id ||
                                  animal.species === "(missing)" ||
                                  deletingId === animal.id
                                }
                              >
                                {deletingId === animal.id ? "Removing..." : "Remove"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-slate-400">
                  Raw Redis list order preserves inserts without any additional sorting applied.
                </p>
                {animals.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-400">
                    No animals saved yet. Add one using the form above.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-800 text-left text-sm text-slate-200">
                      <thead className="bg-slate-800 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Name</th>
                          <th className="px-3 py-2 font-semibold">Species</th>
                          <th className="px-3 py-2 font-semibold">Age (months)</th>
                          <th className="px-3 py-2 font-semibold">Id</th>
                          <th className="px-3 py-2 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {animals.map((animal) => (
                          <tr key={animal.id} className="hover:bg-slate-800/60">
                            <td className="px-3 py-2 font-medium text-slate-100">{animal.name}</td>
                            <td className="px-3 py-2">{toTitleCase(animal.species)}</td>
                            <td className="px-3 py-2">{animal.ageInMonths}</td>
                            <td className="px-3 py-2 text-xs text-slate-500">{animal.id}</td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                                onClick={() => void handleDelete(animal.id)}
                                disabled={!animal.id || deletingId === animal.id}
                              >
                                {deletingId === animal.id ? "Removing..." : "Remove"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
