"use client";
import { useActionState } from "react";
import { saveOrders } from "@/app/actions";
import { initialActionState } from "@/lib/action-state";
import { FormStatus } from "@/components/form-status";
import type { Order } from "@/lib/domain";

export function OrdersForm({ orders }: { orders: Order[] }) {
  const [state, action] = useActionState(saveOrders, initialActionState);
  const byKey = new Map(orders.map((o) => [o.key, o]));
  return (
    <form action={action} className="panel panel-gold">
      <p className="deck">
        Changes take effect today. Earlier check-ins retain the orders that
        applied then.
      </p>
      {[
        "weight",
        "training",
        "calories",
        "protein",
        "fiber",
        "sweets",
        "soda",
        "reading",
      ].map((key) => (
        <div
          key={key}
          className="field-grid"
          style={{
            borderTop: "1px solid var(--line)",
            padding: "15px 0",
            alignItems: "center",
          }}
        >
          <label>
            <input
              type="checkbox"
              name={`${key}_active`}
              defaultChecked={byKey.get(key)?.active ?? true}
            />{" "}
            <strong>{byKey.get(key)?.label ?? key}</strong>
          </label>
          {["calories", "protein", "fiber"].includes(key) ? (
            <label className="field">
              <span>Threshold</span>
              <input
                type="number"
                name={`${key}_threshold`}
                min="1"
                max="20000"
                step="1"
                required
                defaultValue={
                  byKey.get(key)?.threshold ??
                  (key === "calories" ? 2000 : key === "protein" ? 130 : 30)
                }
              />
            </label>
          ) : (
            <span />
          )}
        </div>
      ))}
      <FormStatus state={state} label="Update orders" />
    </form>
  );
}
