import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: mocks }));
import { getLatestWeightsKg } from "./push-notify.server";

beforeEach(() => vi.resetAllMocks());

it("fetches one latest weight per student without downloading weight history", async () => {
  mocks.rpc.mockResolvedValue({ data: [{ student_id: "a", weight_kg: 72.5 }, { student_id: "b", weight_kg: 81 }], error: null });
  expect(await getLatestWeightsKg(["a", "b", "no-weight"])).toEqual(new Map([["a", 72.5], ["b", 81]]));
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("get_latest_weights_kg", { _student_ids: ["a", "b", "no-weight"] });
  expect(mocks.from).not.toHaveBeenCalled();
});

it("keeps chunks below the API row limit and includes every student", async () => {
  mocks.rpc.mockImplementation(async (_name: string, args: { _student_ids: string[] }) => ({
    data: args._student_ids.map(student_id => ({ student_id, weight_kg: 70 })), error: null,
  }));
  const ids = Array.from({ length: 1201 }, (_, i) => `student-${i}`);
  const weights = await getLatestWeightsKg(ids);
  expect(weights.size).toBe(1201);
  expect(weights.get("student-1200")).toBe(70);
  expect(mocks.rpc).toHaveBeenCalledTimes(7);
  expect(mocks.rpc.mock.calls.flatMap(call => (call[1] as { _student_ids: string[] })._student_ids)).toEqual(ids);
});

it("does not query for an empty student list", async () => {
  expect(await getLatestWeightsKg([])).toEqual(new Map());
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("reports query failure rather than silently returning incomplete weights", async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: { message: "Consulta indisponível" } });
  await expect(getLatestWeightsKg(["a"])).rejects.toThrow("Consulta indisponível");
});