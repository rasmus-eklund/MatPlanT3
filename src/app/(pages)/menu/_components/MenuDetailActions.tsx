import Link from "next/link";
import BackButton from "~/components/common/BackButton";
import Icon from "~/components/common/Icon";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { type Recipe } from "~/server/shared";
import RemoveFromMenuButton from "../RemoveFromMenuButton";
import {
  CopyIngredientsMenuItem,
  CopyLinkToRecipe,
} from "~/app/(pages)/recipes/_components/MenuActionRenderers";

type Props = {
  menuId?: string;
  recipe: Recipe;
  back?: boolean;
};

const MenuDetailActions = ({ menuId, recipe, back = true }: Props) => {
  return (
    <>
      {back && (
        <BackButton variant="ghost" size="icon" aria-label="Tillbaka">
          <Icon icon="ArrowLeft" />
        </BackButton>
      )}
      {menuId && <RemoveFromMenuButton id={menuId} name={recipe.name} navigateToMenu />}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon">
              <Icon icon="Ellipsis" />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-full">
          {recipe.isPublic && <CopyLinkToRecipe recipe={recipe} />}
          <DropdownMenuItem
            render={
              <Link href={`/recipes/${recipe.id}/edit`} className="flex items-center gap-2">
                <Icon icon="Pencil" />
                <span>Redigera</span>
              </Link>
            }
          />
          <CopyIngredientsMenuItem recipe={recipe} />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
};

export default MenuDetailActions;
