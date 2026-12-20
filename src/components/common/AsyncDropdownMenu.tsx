"use client";

import { isRedirectError } from "next/dist/client/components/redirect-error";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import Icon from "~/components/common/Icon";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Spinner } from "~/components/ui/spinner";

type AsyncDropdownMenuContextValue = {
  isPending: boolean;
  runAction: (
    action: () => Promise<unknown>,
    successMessage?: string,
    errorMessage?: string,
  ) => void;
};

const AsyncDropdownMenuContext = createContext<AsyncDropdownMenuContextValue | null>(null);

type AsyncDropdownMenuProps = {
  children: ReactNode;
};

export const AsyncDropdownMenu = ({ children }: AsyncDropdownMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const isRunning = useRef(false);

  const runAction: AsyncDropdownMenuContextValue["runAction"] = (
    action,
    successMessage,
    errorMessage,
  ) => {
    if (isRunning.current) {
      return;
    }

    isRunning.current = true;
    setIsOpen(false);
    setIsPending(true);

    void action()
      .then(() => successMessage && toast.success(successMessage))
      .catch((error) => {
        if (isRedirectError(error)) {
          throw error;
        }
        toast.error(errorMessage ?? "Något gick fel");
      })
      .finally(() => {
        isRunning.current = false;
        setIsPending(false);
      });
  };

  return (
    <AsyncDropdownMenuContext.Provider value={{ isPending, runAction }}>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Fler alternativ"
              disabled={isPending}
            >
              {isPending ? <Spinner /> : <Icon icon="Ellipsis" />}
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-max space-y-2 md:space-y-0">
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </AsyncDropdownMenuContext.Provider>
  );
};

type AsyncDropdownMenuItemProps = Omit<
  ComponentProps<typeof DropdownMenuItem>,
  "disabled" | "onClick"
> & {
  action: () => Promise<unknown>;
  errorMessage?: string;
  successMessage?: string;
};

export const AsyncDropdownMenuItem = ({
  action,
  errorMessage,
  successMessage,
  ...props
}: AsyncDropdownMenuItemProps) => {
  const context = useContext(AsyncDropdownMenuContext);

  if (!context) {
    throw new Error("AsyncDropdownMenuItem must be rendered inside AsyncDropdownMenu");
  }

  return (
    <DropdownMenuItem
      {...props}
      disabled={context.isPending}
      onClick={() => context.runAction(action, successMessage, errorMessage)}
    />
  );
};
