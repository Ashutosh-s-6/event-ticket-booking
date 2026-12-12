import { useState, type FormEvent } from "react";
import { Dialog } from "../../components/Dialog";
import { rupeesToPaise } from "../../format";
import { categories, type Category } from "../../types";

export type Filters = {
  name?: string;
  category?: Category;
  venue?: string;
  startDate?: string;
  endDate?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
};

function priceInput(value: number | undefined) {
  return value === undefined ? "" : String(value / 100);
}

export function EventFilters({ filters, onApply, onClose }: { filters: Filters; onApply: (filters: Filters) => void; onClose: () => void }) {
  const [error, setError] = useState("");

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const get = (field: string) => String(values.get(field) ?? "").trim();
    const minPrice = get("min");
    const maxPrice = get("max");
    const minPricePaise = minPrice ? rupeesToPaise(minPrice) : undefined;
    const maxPricePaise = maxPrice ? rupeesToPaise(maxPrice) : undefined;
    if (minPricePaise === null || maxPricePaise === null) {
      setError("Enter a valid INR amount with up to two decimal places.");
      return;
    }
    if (minPricePaise !== undefined && maxPricePaise !== undefined && minPricePaise > maxPricePaise) {
      setError("Maximum price must be at least the minimum price.");
      return;
    }
    const startDate = get("startDate");
    const endDate = get("endDate");
    if (startDate && endDate && endDate < startDate) {
      setError("End date must be on or after the start date.");
      return;
    }
    const category = get("category");
    onApply({
      ...filters,
      category: Object.hasOwn(categories, category) ? category as Category : undefined,
      minPricePaise,
      maxPricePaise,
      venue: get("venue") || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    });
  }

  return (
    <Dialog title="Filter events" onClose={onClose}>
      <form className="form-stack" onSubmit={apply}>
        <label className="field">Category
          <select name="category" defaultValue={filters.category ?? ""}>
            <option value="">All categories</option>
            {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="field">Venue<input name="venue" defaultValue={filters.venue} placeholder="Search by venue" /></label>
        <div className="form-grid">
          <label className="field">Start date<input name="startDate" type="date" defaultValue={filters.startDate} /></label>
          <label className="field">End date<input name="endDate" type="date" defaultValue={filters.endDate} /></label>
        </div>
        <div className="form-grid">
          <label className="field">Minimum price<input name="min" inputMode="decimal" defaultValue={priceInput(filters.minPricePaise)} placeholder="₹0" /></label>
          <label className="field">Maximum price<input name="max" inputMode="decimal" defaultValue={priceInput(filters.maxPricePaise)} placeholder="Any price" /></label>
        </div>
        {error && <p role="alert" className="inline-error">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button button--secondary" onClick={() => onApply({ name: filters.name })}>Clear filters</button>
          <button className="button button--primary">Apply filters</button>
        </div>
      </form>
    </Dialog>
  );
}
