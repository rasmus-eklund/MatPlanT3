"use client";
import type { Recipe } from "~/server/shared";
import { DropdownMenuItem } from "../../../../components/ui/dropdown-menu";
import Icon from "../../../../components/common/Icon";
import { toast } from "sonner";

const copyIngredientsFromRecipe = (recipe: Recipe) => {
  toast.success("Ingredienser kopierade!");
  return navigator.clipboard.writeText(
    recipe.ingredients.map((i) => `${i.quantity} ${i.unit} ${i.ingredient.name}`).join("\n"),
  );
};

export const copyLinkToRecipe = (id: string) => {
  toast.success("Länk kopierad!");
  return navigator.clipboard.writeText(`${window.location.origin}/recipes/${id}`);
};

type Props = { recipe: Recipe };
export const CopyIngredientsMenuItem = ({ recipe }: Props) => (
  <DropdownMenuItem
    onClick={() => copyIngredientsFromRecipe(recipe)}
    render={
      <span className="flex gap-2">
        <Icon icon="Copy" />
        <span>Kopiera ingredienser</span>
      </span>
    }
  />
);

export const CopyLinkToRecipe = ({ recipe }: Props) => (
  <DropdownMenuItem
    onClick={() => copyLinkToRecipe(recipe.id)}
    render={
      <span>
        <Icon icon="HandHelping" />
        <p>Kopiera länk</p>
      </span>
    }
  />
);
