import Link from "next/link";
import PaginationNav from "./PaginationNav";
import { searchRecipes } from "~/server/api/recipes";
import type { SearchRecipeParams, MeilRecipe } from "~/types";
import FoundRecipeActions from "./FoundRecipeActions";

type Props = {
  params: SearchRecipeParams;
};

const FoundRecipes = async ({ params }: Props) => {
  const { hits: recipes, total } = await searchRecipes({ params });
  const totalPages = Math.max(1, Math.ceil(total / params.limit));

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-1 rounded-md">
      <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto px-1">
        {!recipes.length && (
          <p className="rounded-md bg-c2 p-1 text-c5">
            {params.search ? "Hittade inga recept..." : "Här var det tomt..."}
          </p>
        )}
        {!!recipes.length &&
          recipes.map((recipe) => <FoundRecipe key={recipe.id} {...recipe} {...params} />)}
      </ul>
      <PaginationNav
        key={`${params.page}-${params.limit}-${params.search}-${params.shared}`}
        results={recipes.length}
        totalPages={totalPages}
        params={params}
      />
    </section>
  );
};

const FoundRecipe = ({ id, name, isPublic, shared }: MeilRecipe & SearchRecipeParams) => (
  <li className="flex flex-col gap-1 rounded-md bg-c2 p-1 text-c5" key={id}>
    <div className="flex items-center gap-2">
      <Link href={`/recipes/${id}`} className="w-fit truncate text-sm font-semibold text-c5">
        {name}
      </Link>
    </div>
    <FoundRecipeActions id={id} name={name} shared={shared} isPublic={isPublic} />
  </li>
);

export default FoundRecipes;
