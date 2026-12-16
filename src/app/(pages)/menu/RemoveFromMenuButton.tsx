"use client";

import { useState } from "react";
import Icon from "~/components/common/Icon";
import { Button } from "~/components/ui/button";
import { removeMenuItem } from "~/server/api/menu";
import { Spinner } from "~/components/ui/spinner";

type Props = { id: string; name: string; navigateToMenu?: boolean };

const RemoveFromMenuButton = ({ id, name, navigateToMenu }: Props) => {
  const [deleting, setDeleting] = useState(false);

  const handleRemoveMenuItem = async () => {
    setDeleting(true);
    try {
      await removeMenuItem({ id, name, navigateToMenu });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Button variant="ghost" size="sm" onClick={handleRemoveMenuItem}>
      {deleting ? <Spinner /> : <Icon icon="Trash" />}
    </Button>
  );
};

export default RemoveFromMenuButton;
