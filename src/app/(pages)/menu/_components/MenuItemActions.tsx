"use client";
import type { MenuItem } from "~/server/shared";
import { AsyncRemoveFromMenu } from "~/components/common/DropdownActions";
import { AsyncDropdownMenu } from "~/components/common/AsyncDropdownMenu";
import { useState } from "react";
import EditQuantityDialog from "./EditQuantityDialog";
import { DropdownMenuItem } from "~/components/ui/dropdown-menu";
import Icon from "~/components/common/Icon";
import EditDateDialog from "./EditDateDialog";

type Props = {
  item: MenuItem;
};

const MenuItemActions = ({ item }: Props) => {
  const {
    id,
    quantity,
    recipe: { name },
  } = item;
  const [editQuantityOpen, setEditQuantityOpen] = useState(false);
  const [editDateOpen, setEditDateOpen] = useState(false);
  return (
    <>
      <AsyncDropdownMenu>
        <AsyncRemoveFromMenu id={id} name={name} />
        <DropdownMenuItem
          onClick={() => setEditQuantityOpen(true)}
          render={
            <span>
              <Icon icon="Pencil" />
              <span>Ändra kvantitet</span>
            </span>
          }
        />
        <DropdownMenuItem
          onClick={() => setEditDateOpen(true)}
          render={
            <span>
              <Icon icon="Calendar" />
              <span>Ändra datum</span>
            </span>
          }
        />
      </AsyncDropdownMenu>

      <EditQuantityDialog
        id={id}
        quantity={quantity}
        open={editQuantityOpen}
        onOpenChange={setEditQuantityOpen}
      />
      <EditDateDialog item={item} onOpenChange={setEditDateOpen} open={editDateOpen} />
    </>
  );
};

export default MenuItemActions;
