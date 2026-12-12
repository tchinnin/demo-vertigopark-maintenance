import type { ToolRegistrar } from "./context.js";
import { registerCreateWorkOrder } from "./create_work_order.js";
import { registerGetRideModel } from "./get_ride_model.js";
import { registerOpenRide3d } from "./open_ride_3d.js";
import { registerSearchRides } from "./search_rides.js";

export const registrars: ToolRegistrar[] = [registerSearchRides, registerOpenRide3d, registerCreateWorkOrder, registerGetRideModel()];
