import { NextRequest, NextResponse } from "next/server";
import { addSpeciesType, listSpeciesTypes } from "@/lib/zooRepository";

export async function GET() {
  try {
    const species = await listSpeciesTypes();
    return NextResponse.json({ species });
  } catch (error) {
    console.error("Failed to read species", error);
    return NextResponse.json({ error: "Unable to read species." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const rawInput = typeof body?.species === "string" ? body.species : "";
    const normalized = rawInput.trim().toLowerCase();

    if (!normalized) {
      return NextResponse.json(
        { error: "Provide a species name." },
        { status: 400 },
      );
    }

    const species = await addSpeciesType(normalized);
    return NextResponse.json({ species });
  } catch (error) {
    console.error("Failed to add species", error);

    if (error instanceof Error && /already exists/i.test(error.message)) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }

    return NextResponse.json({ error: "Unable to add species." }, { status: 500 });
  }
}
