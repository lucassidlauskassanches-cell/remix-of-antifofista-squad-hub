import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

const TEN_MINUTES = 10 * 60_000;

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  });
  // Rarely-changing data: plan, diet, gallery and account context. Mutations invalidate them explicitly.
  for (const key of [["my-structured-training"], ["my-diet"], ["gallery"], ["my-context"]]) {
    queryClient.setQueryDefaults(key, { staleTime: TEN_MINUTES });
  }
  queryClient.setQueryDefaults(["leaderboard"], { staleTime: 5 * 60_000 });
  queryClient.setQueryDefaults(["leaderboard-trainers"], { staleTime: 5 * 60_000 });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
