import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { characterQueries, type MyCharacter } from "@/entities/character";
import { updateCharacter } from "../api/update-character";

export function useMemberAppearance() {
  const client = useQueryClient();
  const query = characterQueries.me();
  const { data, isError } = useQuery(query);
  const mutation = useMutation({
    mutationFn: updateCharacter,
    onMutate: async (appearance) => {
      await client.cancelQueries({ queryKey: query.queryKey });
      const previous = client.getQueryData<MyCharacter>(query.queryKey);
      if (previous) client.setQueryData(query.queryKey, { ...previous, appearance });
      return previous;
    },
    onSuccess: (next) => client.setQueryData(query.queryKey, next),
    onError: (_error, _appearance, previous) => {
      if (previous) client.setQueryData(query.queryKey, previous);
      return client.invalidateQueries({ queryKey: query.queryKey });
    },
  });
  return { data, isError, mutation };
}
