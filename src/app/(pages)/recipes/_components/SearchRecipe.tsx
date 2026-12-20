"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useDebounceCallback } from "usehooks-ts";
import Icon from "~/components/common/Icon";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import { formatUrl } from "~/lib/utils";
import type { SearchRecipeParams } from "~/types";

type Props = {
  params: SearchRecipeParams;
};

const SearchRecipeForm = ({ params: incomingParams }: Props) => {
  const router = useRouter();
  const [search, setSearch] = useState(incomingParams.search);

  const debouncedReplace = useDebounceCallback((value: string) => {
    router.replace(formatUrl({ ...incomingParams, page: 1, search: value }));
  }, 1000);

  useEffect(() => {
    setSearch(incomingParams.search);
  }, [incomingParams.search]);

  return (
    <div className="flex flex-col gap-2 px-1">
      <div className="flex items-center gap-2">
        <div className="relative flex h-9 min-w-0 flex-1 items-center rounded-md bg-c2">
          <Input
            className="h-full min-w-0 flex-1 border-0 bg-transparent px-2 py-0 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
            id="search-form-search"
            name="search-form-search"
            type="text"
            value={search}
            onChange={({ target: { value } }) => {
              setSearch(value);
              debouncedReplace(value);
            }}
            placeholder="Sök"
          />
          {search && (
            <Button
              onClick={() => {
                setSearch("");
                debouncedReplace.cancel();
                router.push(formatUrl({ ...incomingParams, page: 1, search: "" }));
              }}
              variant="ghost"
              size="sm"
              className="absolute right-0 size-9 px-2 text-c3"
              render={
                <button>
                  <Icon icon="X" />
                </button>
              }
            />
          )}
        </div>
        <DropDown />
      </div>
      <div className="flex gap-2">
        <Button
          className="flex-1"
          variant={incomingParams.shared ? "secondary" : "default"}
          size="lg"
          onClick={() => {
            debouncedReplace.cancel();
            router.push(formatUrl({ ...incomingParams, page: 1, search, shared: false }));
          }}
        >
          Dina recept
        </Button>
        <Button
          className="flex-1"
          variant={incomingParams.shared ? "default" : "secondary"}
          size="lg"
          onClick={() => {
            debouncedReplace.cancel();
            router.push(formatUrl({ ...incomingParams, page: 1, search, shared: true }));
          }}
        >
          Delade recept
        </Button>
      </div>
    </div>
  );
};

const DropDown = () => {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="lg">Nytt recept</Button>} />
      <DropdownMenuContent>
        <DropdownMenuItem
          render={
            <Link className="w-full" href={"/recipes/new/empty"} data-cy="create-empty-recipe-link">
              Tomt
            </Link>
          }
        />
        <DropdownMenuItem
          render={
            <Link className="w-full" href={"/recipes/new/link"}>
              Länk
            </Link>
          }
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default SearchRecipeForm;
