"use client";

import Link from "next/link";
import { type MenuItem } from "~/server/shared";
import MenuItemActions from "./MenuItemActions";
import { unitsAbbr } from "~/lib/constants/units";

type Props = {
  item: MenuItem;
};

const MenuItemComponent = ({ item }: Props) => {
  const { id, recipe, day, quantity } = item;
  const { name, unit } = recipe;

  return (
    <li className="flex justify-between rounded-md bg-c2 p-2 text-c5">
      <div className="flex min-w-0 flex-1 flex-col">
        <Link className="truncate pt-1 text-sm font-bold" href={`/menu/${id}`}>
          {name}
        </Link>
        <p className="text-xs italic">
          {quantity} {unitsAbbr[unit]} {day ?? day}
        </p>
      </div>
      <MenuItemActions item={item} />
    </li>
  );
};

export default MenuItemComponent;
