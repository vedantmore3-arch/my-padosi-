export type ReservationState =
  | "REQUESTED"
  | "ACCEPTED"
  | "CONFIRMED"
  | "PICKUP_SCHEDULED"
  | "ACTIVE"
  | "RETURN_REQUESTED"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED"
  | "DISPUTED";

export type ReservationActor = "owner" | "borrower" | "participant";

const transitions: Partial<
  Record<ReservationState, Partial<Record<ReservationState, ReservationActor>>>
> = {
  REQUESTED: { ACCEPTED: "owner" },
  ACCEPTED: { CONFIRMED: "borrower" },
  CONFIRMED: { PICKUP_SCHEDULED: "participant" },
  PICKUP_SCHEDULED: { ACTIVE: "owner" },
  ACTIVE: { RETURN_REQUESTED: "borrower" },
  RETURN_REQUESTED: { COMPLETED: "owner" },
};

export function canTransitionReservation(
  from: ReservationState,
  to: ReservationState,
  actor: ReservationActor,
): boolean {
  const requiredActor = transitions[from]?.[to];
  return (
    requiredActor === actor ||
    (requiredActor === "participant" && actor !== "participant")
  );
}
