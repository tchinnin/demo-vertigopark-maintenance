import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { rideResult, buildRideView } from "../views.js";
import { WIDGETS } from "../widgets.js";
import type { ToolRegistrar } from "./context.js";
import { READ_ANNOTATIONS, safely } from "./shared.js";

const input = z.object({
  ride: z.string().trim().min(1).describe("Attraction : code (EQ-06-004, le plus sûr), id ou nom (« Hyperloop X »)"),
  park: z.string().trim().min(1).optional().describe("Parc, pour lever l'ambiguïté quand plusieurs parcs ont une attraction du même nom"),
});

export const registerOpenRide3d: ToolRegistrar = (server, ctx) => {
  registerAppTool(
    server,
    "open_ride_3d",
    {
      title: "Afficher l'attraction en 3D avec l'usure des pièces",
      description:
        "Ouvre le widget 3D d'une attraction : modèle 3D du manège, chaque pièce colorée selon son usure (vert < 50 %, jaune 50–70 %, orange 70–85 %, rouge > 85 %), " +
        "fiche de la pièce survolée ou sélectionnée. En plein écran, le widget ajoute l'arbre des pièces et un formulaire pour créer un ordre de travail (OT) " +
        "de remplacement des pièces usées. Renvoie aussi en texte la liste des pièces (avec leur id) et les OT ouverts. " +
        "Si le nom est porté par plusieurs parcs, préciser park ou utiliser le code (search_rides). Lecture seule.",
      inputSchema: input,
      annotations: READ_ANNOTATIONS,
      _meta: { ui: { resourceUri: WIDGETS.ride3d } },
    },
    async ({ ride, park }) => safely(async () => rideResult(await buildRideView(ctx, await ctx.repo.resolveRide(ride, park)))),
  );
};
