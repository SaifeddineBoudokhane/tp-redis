import { NextResponse, type NextRequest } from "next/server";
import { removeAnimal } from "@/lib/zooRepository";

type RouteParams = { id?: string };

export async function DELETE(
  _request: NextRequest,
  context: { params: RouteParams | Promise<RouteParams> },
) {
  try {
    const params = await Promise.resolve(context.params);
    const id = params.id?.trim();

    if (!id) {
      return NextResponse.json({ error: "Provide an animal id." }, { status: 400 });
    }

    const removed = await removeAnimal(id);

    if (!removed) {
      return NextResponse.json({ error: "Animal not found." }, { status: 404 });
    }

    return NextResponse.json({ removed: true });
  } catch (error) {
    console.error("Failed to delete animal", error);
    return NextResponse.json({ error: "Unable to delete animal." }, { status: 500 });
  }
}
