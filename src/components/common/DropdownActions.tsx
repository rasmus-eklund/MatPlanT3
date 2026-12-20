"use client";
import type { Recipe } from "~/server/shared";
import { AsyncDropdownMenuItem } from "~/components/common/AsyncDropdownMenu";
import Icon from "~/components/common/Icon";
import { toast } from "sonner";
import { removeMenuItem } from "~/server/api/menu";
import { delay } from "~/lib/utils";

const writeIngredientsToClipboard = (recipe: Recipe) =>
  navigator.clipboard.writeText(
    recipe.ingredients.map((i) => `${i.quantity} ${i.unit} ${i.ingredient.name}`).join("\n"),
  );

const writeRecipeLinkToClipboard = (id: string) =>
  navigator.clipboard.writeText(`${window.location.origin}/recipes/${id}`);

const copyIngredientsFromRecipe = async (recipe: Recipe) => {
  await delay(500);
  const copy = await writeIngredientsToClipboard(recipe);
  toast.success("Ingredienser kopierade!");
  return copy;
};

export const copyLinkToRecipe = async (id: string) => {
  await delay(500);
  const copy = await writeRecipeLinkToClipboard(id);
  toast.success("Länk kopierad!");
  return copy;
};

type Props = { recipe: Recipe };

export const AsyncCopyIngredientsMenuItem = ({ recipe }: Props) => (
  <AsyncDropdownMenuItem
    action={() => copyIngredientsFromRecipe(recipe)}
    successMessage="Ingredienser kopierade!"
    render={
      <span className="flex gap-2">
        <Icon icon="Copy" />
        <span>Kopiera ingredienser</span>
      </span>
    }
  />
);

export const AsyncCopyLinkToRecipeMenuItem = ({ recipe }: Props) => (
  <AsyncDropdownMenuItem
    action={() => copyLinkToRecipe(recipe.id)}
    successMessage="Länk kopierad!"
    render={
      <span>
        <Icon icon="HandHelping" />
        <p>Kopiera länk</p>
      </span>
    }
  />
);

export const AsyncRemoveFromMenu = ({
  id,
  name,
  navigateToMenu,
}: {
  id: string;
  name: string;
  navigateToMenu?: boolean;
}) => (
  <AsyncDropdownMenuItem
    action={() => removeMenuItem({ id, name, navigateToMenu })}
    successMessage={`Tog bort ${name} från menyn.`}
    render={
      <span>
        <Icon icon="Trash" />
        <p>Ta bort från menyn</p>
      </span>
    }
  />
);
