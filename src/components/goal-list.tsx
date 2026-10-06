import type { evaluateOrders } from "@/lib/domain";

type Evaluated = ReturnType<typeof evaluateOrders>[number];

// During the day an "at most" goal that is still under its limit (calories,
// say) isn't won yet, so it reads "on track so far" until the day is over.
export function goalState(order: Evaluated, isToday: boolean) {
  if (isToday && order.kind === "at_most" && order.status === "met")
    return "pending" as const;
  return order.status;
}

export function GoalList({
  orders,
  isToday,
  showStatus = false,
}: {
  orders: Evaluated[];
  isToday: boolean;
  showStatus?: boolean;
}) {
  return (
    <ul className="orders">
      {orders.map((order) => {
        const state = goalState(order, isToday);
        return (
          <li key={order.key}>
            <span className={`order-mark order-${state}`}>
              {state === "met"
                ? "✓"
                : state === "missed"
                  ? "×"
                  : state === "pending"
                    ? "…"
                    : "·"}
            </span>
            <span className="order-label">
              {order.label}
              {(showStatus || state === "pending") && (
                <small style={{ display: "block", opacity: 0.7 }}>
                  {state === "pending" ? "on track so far" : order.status}
                </small>
              )}
            </span>
            {order.actual && (
              <span className="order-actual">
                {order.actual}
                {order.fromHealth && (
                  <span className="order-source" title="From Apple Health">
                    {" "}
                    · Health
                  </span>
                )}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
