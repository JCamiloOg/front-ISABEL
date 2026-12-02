import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faImage,
  faPalette,
  faPlus,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";

import { Button } from "../../../../../../shared/components/Button";
import { Input } from "../../../../../../shared/components/Inputs/Input";
import type {
  ColorRecord,
  DraftColorBlock,
  DraftSizeVariant,
  SizeRecord,
} from "../services/ProductServices";

interface ProductColorsEditorProps {
  colorBlocks: DraftColorBlock[];
  onChange: React.Dispatch<React.SetStateAction<DraftColorBlock[]>>;
  colors: ColorRecord[];
  sizes: SizeRecord[];
  title?: string;
  subtitle?: string;
}

export const ProductColorsEditor: React.FC<ProductColorsEditorProps> = ({
  colorBlocks,
  onChange,
  colors,
  sizes,
  title = "Variantes de Color, Imágenes y Tallas",
  subtitle = "Selecciona colores, agrega sus imágenes y marca las tallas disponibles",
}) => {
  const handleAddColorBlock = () => {
    const usedColorIds = new Set(colorBlocks.map((b) => b.colorId));
    const nextColor = colors.find((c) => !usedColorIds.has(String(c.id))) || colors[0];
    const defaultColor = nextColor ? String(nextColor.id) : "";
    const defaultSize = sizes[0] ? String(sizes[0].id) : "";

    onChange((prev) => [
      ...prev,
      {
        colorId: defaultColor,
        images: [""],
        sizes: defaultSize ? [{ sizeId: defaultSize, currentStock: "0", discount: "0" }] : [],
      },
    ]);
  };

  const handleRemoveColorBlock = (index: number) => {
    onChange((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleColorIdChange = (index: number, colorId: string) => {
    onChange((prev) =>
      prev.map((block, idx) => (idx === index ? { ...block, colorId } : block))
    );
  };

  const handleAddImage = (colorIndex: number) => {
    onChange((prev) =>
      prev.map((block, idx) =>
        idx === colorIndex ? { ...block, images: [...block.images, ""] } : block
      )
    );
  };

  const handleImageChange = (colorIndex: number, imgIndex: number, value: string) => {
    onChange((prev) =>
      prev.map((block, idx) =>
        idx === colorIndex
          ? {
              ...block,
              images: block.images.map((url, i) => (i === imgIndex ? value : url)),
            }
          : block
      )
    );
  };

  const handleRemoveImage = (colorIndex: number, imgIndex: number) => {
    onChange((prev) =>
      prev.map((block, idx) =>
        idx === colorIndex
          ? {
              ...block,
              images: block.images.filter((_, i) => i !== imgIndex),
            }
          : block
      )
    );
  };

  const handleToggleSize = (colorIndex: number, sizeId: string) => {
    onChange((prev) =>
      prev.map((block, idx) => {
        if (idx !== colorIndex) return block;
        const exists = block.sizes.some((s) => s.sizeId === sizeId);
        if (exists) {
          return {
            ...block,
            sizes: block.sizes.filter((s) => s.sizeId !== sizeId),
          };
        }
        return {
          ...block,
          sizes: [...block.sizes, { sizeId, currentStock: "0", discount: "0" }],
        };
      })
    );
  };

  const handleSizeChange = (
    colorIndex: number,
    sizeId: string,
    field: keyof DraftSizeVariant,
    value: string
  ) => {
    onChange((prev) =>
      prev.map((block, idx) =>
        idx === colorIndex
          ? {
              ...block,
              sizes: block.sizes.map((sz) =>
                sz.sizeId === sizeId ? { ...sz, [field]: value } : sz
              ),
            }
          : block
      )
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:text-brand-sky">
            <FontAwesomeIcon icon={faPalette} className="text-sm" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-app-text">{title}</h3>
            <p className="text-[11px] text-app-muted">{subtitle}</p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          icon={faPlus}
          disabled={colorBlocks.length >= colors.length && colors.length > 0}
          onClick={handleAddColorBlock}
        >
          Agregar color
        </Button>
      </div>

      {colorBlocks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-app-border bg-app-surface-alt/30 p-6 text-center text-xs text-app-muted">
          No has agregado colores todavía. Haz clic en <strong>Agregar color</strong> para configurar sus tallas e imágenes.
        </div>
      ) : (
        <div className="space-y-4">
          {colorBlocks.map((block, colorIndex) => {
            const selectedColorObj = colors.find((c) => String(c.id) === block.colorId);
            const usedOtherColors = new Set(
              colorBlocks.filter((_, i) => i !== colorIndex).map((b) => b.colorId)
            );

            return (
              <div
                key={colorIndex}
                className="rounded-2xl border border-app-border bg-app-surface-alt/30 p-4 space-y-4"
              >
                {/* Cabecera del Color */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-app-border/70">
                  <div className="flex items-center gap-2">
                    <span
                      className="size-4 rounded-full border border-app-border shadow-2xs shrink-0"
                      style={{ backgroundColor: selectedColorObj?.hex || "#94a3b8" }}
                    />
                    <span className="text-xs font-bold text-app-text">
                      Color #{colorIndex + 1}
                      {selectedColorObj ? ` — ${selectedColorObj.color}` : ""}
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    icon={faTrash}
                    onClick={() => handleRemoveColorBlock(colorIndex)}
                    className="text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    Quitar
                  </Button>
                </div>

                {/* Selector de Color estilo píldora (igual a PurchaseFormModal) */}
                <div className="space-y-2">
                  <span className="block text-[11px] font-semibold text-app-muted">
                    Selecciona el color:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {colors.map((c) => {
                      const cId = String(c.id);
                      const isActive = block.colorId === cId;
                      const isUsedElsewhere = usedOtherColors.has(cId);

                      return (
                        <button
                          key={c.id}
                          type="button"
                          disabled={isUsedElsewhere}
                          onClick={() => handleColorIdChange(colorIndex, cId)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                            isActive
                              ? "bg-brand-royal text-white shadow-xs ring-2 ring-brand-royal/30 font-bold cursor-pointer"
                              : isUsedElsewhere
                              ? "border border-app-border/50 bg-app-surface-alt/40 text-app-muted/50 cursor-not-allowed opacity-50"
                              : "border border-app-border bg-app-surface text-app-text hover:border-brand-royal/40 cursor-pointer"
                          }`}
                        >
                          <span
                            className="size-3 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: c.hex || "#94a3b8" }}
                          />
                          <span>{c.color}</span>
                          {isActive && <FontAwesomeIcon icon={faCheck} className="text-[10px]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Selector de Tallas estilo píldora (igual a PurchaseFormModal) */}
                <div className="space-y-2 pt-2 border-t border-app-border/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-app-muted">
                      Tallas disponibles para{" "}
                      <span className="text-brand-royal dark:text-brand-sky font-bold">
                        {selectedColorObj?.color || "este color"}
                      </span>
                      :
                    </span>
                    <span className="text-[11px] text-app-muted">
                      Haz clic para marcar o desmarcar tallas
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {sizes.map((sz) => {
                      const sId = String(sz.id);
                      const isVariantActive = block.sizes.some((s) => s.sizeId === sId);

                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => handleToggleSize(colorIndex, sId)}
                          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer ${
                            isVariantActive
                              ? "bg-brand-royal text-white shadow-xs ring-2 ring-brand-royal/30 font-bold"
                              : "border border-app-border bg-app-surface text-app-text hover:border-brand-royal/40"
                          }`}
                        >
                          <span>Talla {sz.sizeNumber}</span>
                          {isVariantActive && (
                            <FontAwesomeIcon icon={faCheck} className="text-[10px]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Sub-tabla compacta para Stock y Descuento de las tallas marcadas */}
                  {block.sizes.length > 0 && (
                    <div className="rounded-xl border border-app-border bg-app-surface overflow-hidden shadow-2xs mt-3">
                      <div className="flex items-center justify-between px-4 py-2 bg-app-surface-alt/75 border-b border-app-border text-xs">
                        <span className="font-bold text-app-text">
                          Stock y Descuento por Talla
                        </span>
                        <span className="text-app-muted text-[11px]">
                          {block.sizes.length}{" "}
                          {block.sizes.length === 1 ? "talla seleccionada" : "tallas seleccionadas"}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-app-border/70 text-app-muted uppercase font-bold text-[10px] tracking-wider bg-app-surface-alt/30">
                              <th className="py-2 px-3 w-24">Talla</th>
                              <th className="py-2 px-3 text-center">Stock Inicial</th>
                              <th className="py-2 px-3 text-center">Descuento (%)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-app-border/60">
                            {block.sizes.map((sz) => {
                              const sizeObj = sizes.find((s) => String(s.id) === sz.sizeId);
                              return (
                                <tr
                                  key={sz.sizeId}
                                  className="hover:bg-app-surface-alt/40 transition-colors"
                                >
                                  <td className="py-2 px-3">
                                    <span className="inline-block rounded-md border border-app-border bg-app-surface-alt px-2.5 py-1 text-xs font-bold text-app-text">
                                      {sizeObj?.sizeNumber || sz.sizeId}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-center">
                                    <input
                                      type="number"
                                      min="0"
                                      value={sz.currentStock}
                                      onChange={(e) =>
                                        handleSizeChange(
                                          colorIndex,
                                          sz.sizeId,
                                          "currentStock",
                                          e.target.value
                                        )
                                      }
                                      className="w-24 rounded-lg border border-app-border bg-app-surface py-1 px-2 text-center text-xs font-bold text-app-text outline-none focus:border-brand-royal"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-center">
                                    <input
                                      type="number"
                                      min="0"
                                      max="100"
                                      value={sz.discount}
                                      onChange={(e) =>
                                        handleSizeChange(
                                          colorIndex,
                                          sz.sizeId,
                                          "discount",
                                          e.target.value
                                        )
                                      }
                                      className="w-24 rounded-lg border border-app-border bg-app-surface py-1 px-2 text-center text-xs font-semibold text-app-text outline-none focus:border-brand-royal"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                {/* URLs de Imágenes */}
                <div className="space-y-2 pt-2 border-t border-app-border/60">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-app-muted flex items-center gap-1.5">
                      <FontAwesomeIcon icon={faImage} />
                      Imágenes del color
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      icon={faPlus}
                      onClick={() => handleAddImage(colorIndex)}
                    >
                      Añadir URL
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {block.images.map((url, imgIndex) => (
                      <div key={imgIndex} className="flex items-center gap-2">
                        <Input
                          placeholder="https://..."
                          value={url}
                          onChange={(e) =>
                            handleImageChange(colorIndex, imgIndex, e.target.value)
                          }
                          size="sm"
                        />
                        {block.images.length > 1 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            icon={faTrash}
                            onClick={() => handleRemoveImage(colorIndex, imgIndex)}
                            className="text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ProductColorsEditor;
