import { NextRequest, NextResponse } from "next/server";
import { addAnimal, listAnimals, listAnimalsByAge, type AnimalInput } from "@/lib/zooRepository";

export async function GET() {
  try {
    const [animals, animalsByAge] = await Promise.all([listAnimals(), listAnimalsByAge()]);
    return NextResponse.json({ animals, animalsByAge });
  } catch (error) {
    console.error("Failed to read animals", error);
    return NextResponse.json({ error: "Unable to read animals." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<AnimalInput>;
    const name = body?.name?.trim() ?? "";
    const species = (body?.species ?? "").toString().trim().toLowerCase();
    const ageInMonths = Number(body?.ageInMonths);

    if (!name || !species || !Number.isFinite(ageInMonths)) {
      return NextResponse.json(
        { error: "Please provide name, species, and age in months." },
        { status: 400 },
      );
    }

    const animal = await addAnimal({ name, species, ageInMonths });
    return NextResponse.json({ animal });
  } catch (error) {
    console.error("Failed to store animal", error);

    if (error instanceof Error) {
      if (/not registered/i.test(error.message)) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      if (/already exists/i.test(error.message)) {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
    }

    return NextResponse.json({ error: "Unable to store animal." }, { status: 500 });
  }
}
