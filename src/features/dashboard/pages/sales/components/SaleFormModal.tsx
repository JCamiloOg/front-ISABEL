import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlus,
  faTrashCan,
  faCartPlus,
  faCashRegister,
  faUser,
  faReceipt,
  faImage,
  faTag,
  faRulerCombined,
  faPalette,
  faMoneyBillWave,
  faLayerGroup,
  faShoePrints,
  faCheck,
} from "@fortawesome/free-solid-svg-icons";
import Modal from "../../../../../shared/components/Modal";
import { Input } from "../../../../../shared/components/Inputs/Input";
import { Select } from "../../../../../shared/components/Inputs/Select";
import SelectBySearch, {
  type SelectBySearchOption,
} from "../../../../../shared/components/Inputs/SelectBySearch";
import { Button } from "../../../../../shared/components/Button";
import { Toast } from "../../../../../shared/utils/alerts";
import {
  getCustomersForSale,
  getProductsForSale,
  type CashRegisterOption,
  type CreateSalePayload,
  type PaymentMethodOption,
  type ProductForSaleItem,
  type SaleUserSummary,
} from "../services/salesServices";

interface FlattenedVariantOption {
  variantId: number;
  productName: string;
  sku?: string | null;
  colorName: string;
  colorHex?: string;
  sizeNumber: string;
  imageUrl?: string | null;
  unitPrice: number;
  currentStock: number;
}

type SaleProductColor = NonNullable<ProductForSaleItem["productColors"]>[number];
type SaleProductVariant = NonNullable<SaleProductColor["productVariants"]>[number];

interface SaleFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  cashRegisters: CashRegisterOption[];
  paymentMethods: PaymentMethodOption[];
  defaultSellerId: string;
  onSubmit: (payload: CreateSalePayload) => Promise<void>;
  isLoading: boolean;
}

export function SaleFormModal({
  isOpen,
  onClose,
  cashRegisters,
  paymentMethods,
  defaultSellerId,
  onSubmit,
  isLoading,
}: SaleFormModalProps) {
  const [customers, setCustomers] = useState<SaleUserSummary[]>([]);
  const [products, setProducts] = useState<ProductForSaleItem[]>([]);
  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState<boolean>(false);

  // Campos de Sale
  const [customerId, setCustomerId] = useState<string>("");
  const [sellerId, setSellerId] = useState<string>("");
  const [discount, setDiscount] = useState<string>("0");
  const [vat, setVat] = useState<string>("19");
  const [isCredit, setIsCredit] = useState<boolean>(false);

  // Campos de Payment (abono o pago inicial)
  const [cashRegisterId, setCashRegisterId] = useState<string>("");
  const [paymentMethodId, setPaymentMethodId] = useState<string>("");
  const [initialAmount, setInitialAmount] = useState<string>("");
  const [paymentNotes, setPaymentNotes] = useState<string>("");

  // Selector interactivo tipo Compras (Producto -> Color -> Tallas con stock)
  const [productOptions, setProductOptions] = useState<
    SelectBySearchOption<ProductForSaleItem>[]
  >([]);
  const [isSearchingProducts, setIsSearchingProducts] = useState<boolean>(false);
  const productDebounceTimer = useRef<number | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<ProductForSaleItem | null>(null);
  const [selectedColor, setSelectedColor] = useState<SaleProductColor | null>(null);
  const [selectedVariants, setSelectedVariants] = useState<
    Record<number, { quantity: number; unitPrice: number }>
  >({});

  // Carrito definitivo
  const [cartItems, setCartItems] = useState<
    { variantId: number; quantity: number; unitPrice: number }[]
  >([]);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);

  // Mapa rápido de metadatos por variantId para la tabla inferior
  const variantMetadataMap = useMemo(() => {
    const map = new Map<number, FlattenedVariantOption>();
    for (const prod of products) {
      const basePrice = Number(prod.salePrice) || 0;
      for (const pc of prod.productColors || []) {
        const refImage =
          (pc as { colorImages?: { image: string }[] }).colorImages?.[0]?.image ||
          prod.image ||
          null;

        for (const v of pc.productVariants || []) {
          map.set(v.id, {
            variantId: v.id,
            productName: prod.name,
            sku: prod.sku,
            colorName: pc.color?.name || "",
            colorHex: pc.color?.hex,
            sizeNumber: v.size?.sizeNumber || "",
            imageUrl: refImage,
            unitPrice: basePrice,
            currentStock: v.currentStock,
          });
        }
      }
    }
    return map;
  }, [products]);

  const mapProductsToOptions = useCallback(
    (prodsList: ProductForSaleItem[]): SelectBySearchOption<ProductForSaleItem>[] => {
      return prodsList.map((prod) => {
        const price = Number(prod.salePrice) || 0;
        const formattedPrice = price
          ? ` — ${new Intl.NumberFormat("es-CO", {
              style: "currency",
              currency: "COP",
              maximumFractionDigits: 0,
            }).format(price)}`
          : "";
        const totalStock = (prod.productColors || []).reduce(
          (sumColors, pc) =>
            sumColors +
            (pc.productVariants || []).reduce(
              (sumVars, v) => sumVars + (v.currentStock || 0),
              0
            ),
          0
        );

        return {
          value: prod.id,
          label: `${prod.name}${formattedPrice}`,
          sublabel: `SKU: ${prod.sku || "N/A"} • Stock total: ${totalStock} und.`,
          raw: prod,
        };
      });
    },
    []
  );

  // Búsqueda de productos vía API (con caché local para la tabla inferior)
  const handleProductSearch = useCallback(
    (search: string) => {
      if (productDebounceTimer.current) clearTimeout(productDebounceTimer.current);

      productDebounceTimer.current = window.setTimeout(async () => {
        try {
          setIsSearchingProducts(true);
          const response = await getProductsForSale(search);
          const prodsList: ProductForSaleItem[] = response.data?.products || [];

          setProducts((prev) => {
            const merged = new Map<number, ProductForSaleItem>();
            prev.forEach((p) => merged.set(p.id, p));
            prodsList.forEach((p) => merged.set(p.id, p));
            return Array.from(merged.values());
          });

          setProductOptions(mapProductsToOptions(prodsList));
        } catch {
          Toast.fire({
            icon: "error",
            title: "Error al buscar productos disponibles.",
          });
        } finally {
          setIsSearchingProducts(false);
        }
      }, 300);
    },
    [mapProductsToOptions]
  );

  // Cargar clientes y productos al abrir
  useEffect(() => {
    if (!isOpen) return;

    const loadCatalogs = async () => {
      try {
        setIsLoadingCatalogs(true);
        const [custRes, prodRes] = await Promise.all([
          getCustomersForSale(""),
          getProductsForSale(""),
        ]);
        const loadedCustomers = custRes.data.customers || [];
        const loadedProducts = prodRes.data.products || [];

        setCustomers(loadedCustomers);
        setProducts(loadedProducts);
        setProductOptions(mapProductsToOptions(loadedProducts));
        setCustomerId(loadedCustomers[0]?.identityDocument || "");
        setSellerId(defaultSellerId || loadedCustomers[0]?.identityDocument || "");
      } catch {
        Toast.fire({
          icon: "error",
          title: "No se pudieron cargar clientes o productos disponibles.",
        });
      } finally {
        setIsLoadingCatalogs(false);
      }
    };

    setDiscount("0");
    setVat("19");
    setIsCredit(false);
    setCashRegisterId(cashRegisters[0] ? String(cashRegisters[0].id) : "");
    setPaymentMethodId(paymentMethods[0] ? String(paymentMethods[0].id) : "");
    setInitialAmount("");
    setPaymentNotes("");
    setSelectedProduct(null);
    setSelectedColor(null);
    setSelectedVariants({});
    setCartItems([]);

    loadCatalogs();

    return () => {
      if (productDebounceTimer.current) clearTimeout(productDebounceTimer.current);
    };
  }, [isOpen, cashRegisters, paymentMethods, defaultSellerId, mapProductsToOptions]);

  // Selección de Producto en SelectBySearch
  const handleSelectProduct = (option?: SelectBySearchOption<ProductForSaleItem>) => {
    const prod = option?.raw || null;
    setSelectedProduct(prod);

    const colors = prod?.productColors || [];
    // Priorizar el primer color que tenga al menos 1 talla con stock > 0
    const firstColorWithStock =
      colors.find((c) => (c.productVariants || []).some((v) => v.currentStock > 0)) ||
      colors[0] ||
      null;

    setSelectedColor(firstColorWithStock);

    if (firstColorWithStock) {
      const firstAvailableVar = (firstColorWithStock.productVariants || []).find(
        (v) => v.currentStock > 0
      );
      if (firstAvailableVar) {
        const basePrice = Number(prod?.salePrice) || 0;
        setSelectedVariants({
          [firstAvailableVar.id]: { quantity: 1, unitPrice: basePrice },
        });
        return;
      }
    }
    setSelectedVariants({});
  };

  // Selección de Color
  const handleSelectColor = (color: SaleProductColor) => {
    setSelectedColor(color);
    const firstAvailableVar = (color.productVariants || []).find(
      (v) => v.currentStock > 0
    );
    if (firstAvailableVar) {
      const basePrice = Number(selectedProduct?.salePrice) || 0;
      setSelectedVariants({
        [firstAvailableVar.id]: { quantity: 1, unitPrice: basePrice },
      });
    } else {
      setSelectedVariants({});
    }
  };

  // Toggle de Talla (solo permite seleccionar si currentStock > 0)
  const handleToggleVariant = (variant: SaleProductVariant) => {
    if (variant.currentStock <= 0) {
      Toast.fire({
        icon: "warning",
        title: "Esta talla no tiene existencias disponibles.",
      });
      return;
    }

    setSelectedVariants((prev) => {
      const copy = { ...prev };
      if (copy[variant.id]) {
        delete copy[variant.id];
      } else {
        const basePrice = Number(selectedProduct?.salePrice) || 0;
        copy[variant.id] = { quantity: 1, unitPrice: basePrice };
      }
      return copy;
    });
  };

  // Cambiar cantidad en la mini-tabla respetando el stock máximo
  const handleVariantQuantityChange = (
    variantId: number,
    rawVal: number,
    maxStock: number
  ) => {
    const clamped = Math.min(maxStock, Math.max(1, rawVal || 1));
    setSelectedVariants((prev) => ({
      ...prev,
      [variantId]: {
        ...prev[variantId],
        quantity: clamped,
      },
    }));
  };

  // Agregar todas las tallas seleccionadas al carrito
  const handleAddSelectedToCart = () => {
    if (!selectedProduct || !selectedColor) return;

    const entries = Object.entries(selectedVariants);
    if (entries.length === 0) {
      Toast.fire({
        icon: "warning",
        title: "Selecciona al menos una talla para agregar a la venta.",
      });
      return;
    }

    // Validar stock acumulado (carrito + nuevo ingreso) antes de mutar estado
    for (const [varIdStr, cfg] of entries) {
      const vId = Number(varIdStr);
      const variantObj = (selectedColor.productVariants || []).find((v) => v.id === vId);
      if (!variantObj) continue;

      const existing = cartItems.find((i) => i.variantId === vId);
      const currentQty = existing ? existing.quantity : 0;

      if (currentQty + cfg.quantity > variantObj.currentStock) {
        Toast.fire({
          icon: "warning",
          title: `Stock insuficiente en Talla ${
            variantObj.size?.sizeNumber || vId
          }. Disponible: ${variantObj.currentStock} und.`,
        });
        return;
      }
    }

    setCartItems((prev) => {
      const updated = [...prev];
      for (const [varIdStr, cfg] of entries) {
        const vId = Number(varIdStr);
        const idx = updated.findIndex((i) => i.variantId === vId);
        if (idx >= 0) {
          updated[idx] = {
            ...updated[idx],
            quantity: updated[idx].quantity + cfg.quantity,
          };
        } else {
          updated.push({
            variantId: vId,
            quantity: cfg.quantity,
            unitPrice: cfg.unitPrice,
          });
        }
      }
      return updated;
    });

    setSelectedVariants({});
  };

  const handleRemoveItem = (variantId: number) => {
    setCartItems((prev) => prev.filter((item) => item.variantId !== variantId));
  };

  const totals = useMemo(() => {
    const totalUnits = cartItems.reduce((acc, i) => acc + i.quantity, 0);
    const subtotal = cartItems.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0);
    const discountPct = Math.min(100, Math.max(0, Number(discount) || 0));
    const vatPct = Math.max(0, Number(vat) || 0);

    const discountAmount = subtotal * (discountPct / 100);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const vatAmount = taxableBase * (vatPct / 100);
    const total = Math.round(taxableBase + vatAmount);

    return { totalUnits, subtotal, discountPct, discountAmount, vatPct, vatAmount, total };
  }, [cartItems, discount, vat]);

  // Si es venta de contado, sincronizar automáticamente el monto de pago con el total
  useEffect(() => {
    if (!isCredit) {
      setInitialAmount(totals.total > 0 ? String(totals.total) : "");
    }
  }, [isCredit, totals.total]);

  const paidNow = Number(initialAmount) || 0;
  const pendingBalance = Math.max(0, totals.total - paidNow);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!customerId) {
      Toast.fire({ icon: "warning", title: "Selecciona un cliente para la venta." });
      return;
    }
    if (!sellerId) {
      Toast.fire({ icon: "warning", title: "Selecciona el vendedor responsable." });
      return;
    }
    if (cartItems.length === 0) {
      Toast.fire({ icon: "warning", title: "Agrega al menos un producto a la venta." });
      return;
    }

    if (!isCredit && paidNow < totals.total) {
      Toast.fire({
        icon: "warning",
        title: "En ventas de contado el pago debe cubrir el total de la factura.",
      });
      return;
    }

    if (paidNow > 0 && (!cashRegisterId || !paymentMethodId)) {
      Toast.fire({
        icon: "warning",
        title: "Selecciona la caja y el método de pago para registrar el ingreso.",
      });
      return;
    }

    const payload: CreateSalePayload = {
      saleInfo: {
        customerId,
        userId: sellerId,
        discount: Math.min(100, Math.max(0, Number(discount) || 0)),
        isCredit,
        isDirectSale: true,
        vat: Math.max(0, Number(vat) || 0),
        status: isCredit && paidNow < totals.total ? "Pendiente" : "Entregada",
      },
      saleDetails: cartItems,
      ...(paidNow > 0
        ? {
            initialPayment: {
              cashRegisterId: Number(cashRegisterId),
              userId: sellerId,
              paymentMethodId: Number(paymentMethodId),
              amount: paidNow,
              notes: paymentNotes.trim() || null,
            },
          }
        : {}),
    };

    await onSubmit(payload);
  };

  // Listados derivados del selector interactivo
  const availableColors = selectedProduct?.productColors || [];
  const availableVariants = selectedColor?.productVariants || [];
  const selectedVariantKeys = Object.keys(selectedVariants).map(Number);
  const selectedCount = selectedVariantKeys.length;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Registrar Nueva Venta"
      description="Completa los datos del cliente, referencias vendidas y el recaudo en caja"
      icon={faCashRegister}
      size="2xl"
      footer={
        <div className="flex w-full items-center justify-between sm:justify-end gap-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={faCartPlus}
            onClick={handleSubmit}
            disabled={isLoading || cartItems.length === 0}
          >
            {isLoading
              ? "Registrando..."
              : `Confirmar Venta (${formatCurrency(totals.total)})`}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Fila superior: Modalidad + Canal + Estado resultante */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-app-surface-alt/70 border border-app-border">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-app-muted">
              Configuración de Venta:
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${
                isCredit
                  ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              }`}
            >
              {isCredit ? "Crédito / Abonos" : "Contado"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
              Punto de Venta (POS)
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-app-muted">Artículos en carrito:</span>
            <span className="inline-flex items-center rounded-full bg-brand-royal/10 px-2.5 py-0.5 font-bold text-brand-royal dark:bg-brand-sky/20 dark:text-brand-sky">
              {totals.totalUnits} {totals.totalUnits === 1 ? "unidad" : "unidades"}
            </span>
          </div>
        </div>

        {/* Bloque de 2 Tarjetas: Cliente/Atención + Condiciones y Resumen Financiero */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Tarjeta 1: Información del Cliente y Atención */}
          <div className="p-4 rounded-2xl border border-app-border bg-app-surface flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-2 pb-2.5 border-b border-app-border/70 mb-3">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:bg-brand-sky/15 dark:text-brand-sky">
                  <FontAwesomeIcon icon={faUser} className="text-xs" />
                </span>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-muted">
                  Información del Cliente y Atención
                </h4>
              </div>

              <div className="space-y-3">
                <Select
                  label="Cliente *"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  options={
                    isLoadingCatalogs
                      ? [{ value: "", label: "Cargando clientes..." }]
                      : customers.length > 0
                      ? customers.map((c) => ({
                          value: c.identityDocument,
                          label: `${c.firstName} ${c.lastName} (${c.identityDocument})`,
                        }))
                      : [{ value: "", label: "No hay clientes activos" }]
                  }
                />

                <Select
                  label="Vendedor Responsable *"
                  value={sellerId}
                  onChange={(e) => setSellerId(e.target.value)}
                  options={
                    customers.length > 0
                      ? customers.map((u) => ({
                          value: u.identityDocument,
                          label: `${u.firstName} ${u.lastName} (${u.identityDocument})`,
                        }))
                      : [{ value: "", label: "Sin usuarios disponibles" }]
                  }
                />

                <Select
                  label="Modalidad de Venta"
                  value={isCredit ? "credit" : "cash"}
                  onChange={(e) => setIsCredit(e.target.value === "credit")}
                  options={[
                    { value: "cash", label: "Contado (Pago inmediato)" },
                    { value: "credit", label: "Crédito / Abonos" },
                  ]}
                />
              </div>
            </div>
          </div>

          {/* Tarjeta 2: Impuestos, Descuento y Resumen Financiero */}
          <div className="p-4 rounded-2xl border border-app-border bg-app-surface flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 pb-2.5 border-b border-app-border/70 mb-3">
                <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                  <FontAwesomeIcon icon={faReceipt} className="text-xs" />
                </span>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-muted">
                  Totales, Impuestos y Descuentos
                </h4>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-3">
                <Input
                  type="number"
                  label="Descuento (%)"
                  min={0}
                  max={100}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
                <Input
                  type="number"
                  label="IVA (%)"
                  min={0}
                  max={100}
                  value={vat}
                  onChange={(e) => setVat(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 text-xs pt-2 border-t border-app-border/60">
                <div className="flex items-center justify-between">
                  <span className="text-app-muted">Subtotal Artículos:</span>
                  <span className="font-semibold text-app-text">
                    {formatCurrency(totals.subtotal)}
                  </span>
                </div>
                {totals.discountPct > 0 && (
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                    <span>Descuento ({totals.discountPct}%):</span>
                    <span className="font-semibold">
                      -{formatCurrency(totals.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-app-muted">IVA ({totals.vatPct}%):</span>
                  <span className="font-medium text-app-text">
                    {formatCurrency(totals.vatAmount)}
                  </span>
                </div>
                {isCredit && totals.total > 0 && (
                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                    <span>Saldo Pendiente Estimado:</span>
                    <span className="font-bold">
                      {formatCurrency(pendingBalance)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-app-border/70 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-app-muted">
                Total Factura:
              </span>
              <span className="text-lg font-black text-brand-royal dark:text-brand-sky">
                {formatCurrency(totals.total)}
              </span>
            </div>
          </div>
        </div>

        {/* Sección Interactiva de Selección de Productos, Colores y Tallas (Estilo Compras) */}
        <div className="rounded-2xl border border-app-border bg-app-surface shadow-xs transition-all">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-app-border/70 bg-app-surface-alt/40 px-5 py-3 rounded-t-2xl">
            <div className="flex items-center gap-2.5">
              <span className="flex size-6 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:bg-brand-sky/15 dark:text-brand-sky text-xs">
                <FontAwesomeIcon icon={faLayerGroup} />
              </span>
              <span className="text-xs font-bold tracking-tight text-app-text">
                Selección de Productos y Tallas en Inventario
              </span>
            </div>
            <span className="text-[11px] text-app-muted">
              Solo se permiten tallas con existencias disponibles
            </span>
          </div>

          <div className="p-5 space-y-4">
            {/* Fila: Seleccionar Producto y Color Disponible */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7">
                <label className="text-[11px] font-bold uppercase tracking-wider text-app-muted mb-1.5 block">
                  SELECCIONAR PRODUCTO
                </label>
                <SelectBySearch<ProductForSaleItem>
                  placeholder="Seleccionar calzado..."
                  searchPlaceholder="Escribe para buscar calzado..."
                  options={productOptions}
                  value={selectedProduct?.id}
                  onChange={(_, opt) => handleSelectProduct(opt)}
                  onSearchChange={handleProductSearch}
                  isLoading={isSearchingProducts}
                  iconLeft={faShoePrints}
                  size="md"
                />
              </div>

              <div className="lg:col-span-5">
                <label className="text-[11px] font-bold tracking-wider text-app-muted mb-1.5 block">
                  Color Disponible *
                </label>

                {!selectedProduct ? (
                  <div className="text-xs text-app-muted italic py-2.5">
                    Selecciona un producto para ver colores
                  </div>
                ) : availableColors.length === 0 ? (
                  <div className="text-xs text-app-muted italic py-2.5">
                    Sin colores registrados para este producto
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {availableColors.map((colorObj) => {
                      const isColorActive = selectedColor?.id === colorObj.id;
                      const colorName = colorObj.color?.name || `Color #${colorObj.id}`;
                      const hex = colorObj.color?.hex;
                      const hasStockInColor = (colorObj.productVariants || []).some(
                        (v) => v.currentStock > 0
                      );

                      return (
                        <button
                          key={colorObj.id}
                          type="button"
                          onClick={() => handleSelectColor(colorObj)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer ${
                            isColorActive
                              ? "bg-brand-royal text-white shadow-xs dark:bg-brand-royal ring-2 ring-brand-royal/30"
                              : hasStockInColor
                              ? "border border-app-border bg-app-surface text-app-text hover:border-brand-royal/40 hover:bg-app-surface-alt"
                              : "border border-app-border/50 bg-app-surface-alt/40 text-app-muted opacity-60"
                          }`}
                        >
                          {hex && (
                            <span
                              className="size-2.5 rounded-full border border-white/30 inline-block shrink-0 shadow-2xs"
                              style={{ backgroundColor: hex }}
                            />
                          )}
                          <span>{colorName}</span>
                          {isColorActive && (
                            <FontAwesomeIcon icon={faCheck} className="text-[10px] ml-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Sub-Panel: Tallas Disponibles + Cantidades por Talla */}
            {selectedProduct && selectedColor && (
              <div className="rounded-xl border border-app-border/80 bg-app-surface-alt/40 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-app-text">
                    Tallas disponibles para{" "}
                    <span className="text-brand-royal dark:text-brand-sky">
                      {selectedColor.color?.name || "el color seleccionado"}
                    </span>
                    :
                  </span>
                  <span className="text-[11px] text-app-muted">
                    Selecciona una o varias tallas con stock para configurar cantidades
                  </span>
                </div>

                {availableVariants.length === 0 ? (
                  <p className="text-xs text-app-muted italic">
                    No hay tallas registradas para esta combinación de color.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {availableVariants.map((variantObj) => {
                      const isVariantActive = Boolean(selectedVariants[variantObj.id]);
                      const sizeNumber = variantObj.size?.sizeNumber || variantObj.id;
                      const stock = variantObj.currentStock;
                      const isOutOfStock = stock <= 0;

                      return (
                        <button
                          key={variantObj.id}
                          type="button"
                          disabled={isOutOfStock}
                          onClick={() => handleToggleVariant(variantObj)}
                          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                            isOutOfStock
                              ? "border border-app-border/50 bg-app-surface-alt/40 text-app-muted opacity-50 cursor-not-allowed"
                              : isVariantActive
                              ? "bg-brand-royal text-white shadow-xs dark:bg-brand-royal ring-2 ring-brand-royal/30 font-bold cursor-pointer"
                              : "border border-app-border bg-app-surface text-app-text hover:border-brand-royal/40 hover:bg-app-surface cursor-pointer"
                          }`}
                        >
                          <span>Talla {sizeNumber}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-md font-mono ${
                              isVariantActive
                                ? "bg-white/20 text-white font-bold"
                                : "bg-app-surface-alt text-app-muted"
                            }`}
                          >
                            {stock} disp.
                          </span>
                          {isVariantActive && (
                            <FontAwesomeIcon icon={faCheck} className="text-[10px]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub-tabla flotante para configurar cantidades por talla */}
                {selectedCount > 0 && (
                  <div className="rounded-xl border border-app-border bg-app-surface overflow-hidden shadow-2xs mt-3">
                    <div className="flex items-center justify-between px-4 py-2.5 bg-app-surface-alt/75 border-b border-app-border text-xs">
                      <span className="font-bold text-app-text">
                        Cantidades por Talla ({selectedProduct.name} -{" "}
                        {selectedColor.color?.name || "Color seleccionado"})
                      </span>
                      <span className="text-app-muted text-[11px]">
                        {selectedCount}{" "}
                        {selectedCount === 1
                          ? "talla seleccionada"
                          : "tallas seleccionadas"}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-app-border/70 text-app-muted uppercase font-bold text-[10px] tracking-wider bg-app-surface-alt/30">
                            <th className="py-2.5 px-3 w-20">Talla</th>
                            <th className="py-2.5 px-3 w-36 text-center">
                              Cantidad a Vender
                            </th>
                            <th className="py-2.5 px-3 w-36 text-right">
                              Precio Venta
                            </th>
                            <th className="py-2.5 px-3 w-32 text-right">Subtotal</th>
                            <th className="py-2.5 px-3 w-32 text-center">Existencias</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-app-border/60">
                          {selectedVariantKeys.map((vId) => {
                            const variantObj = availableVariants.find(
                              (v) => v.id === vId
                            );
                            const cfg = selectedVariants[vId];
                            const maxStock = variantObj?.currentStock || 1;
                            const lineSubtotal = (cfg.quantity || 0) * (cfg.unitPrice || 0);

                            return (
                              <tr
                                key={vId}
                                className="hover:bg-app-surface-alt/40 transition-colors"
                              >
                                <td className="py-2.5 px-3">
                                  <span className="inline-block rounded-md border border-app-border bg-app-surface-alt px-2.5 py-1 text-xs font-bold text-app-text">
                                    {variantObj?.size?.sizeNumber ||
                                      variantObj?.id ||
                                      "N/A"}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <input
                                    type="number"
                                    min={1}
                                    max={maxStock}
                                    value={cfg.quantity}
                                    onChange={(e) =>
                                      handleVariantQuantityChange(
                                        vId,
                                        Number(e.target.value),
                                        maxStock
                                      )
                                    }
                                    className="w-20 rounded-lg border border-app-border bg-app-surface py-1 px-2 text-center text-xs font-bold text-app-text outline-none focus:border-brand-royal"
                                  />
                                </td>
                                <td className="py-2.5 px-3 text-right font-semibold text-app-text font-mono">
                                  {formatCurrency(cfg.unitPrice)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-brand-royal dark:text-brand-sky font-mono">
                                  {formatCurrency(lineSubtotal)}
                                </td>
                                <td className="py-2.5 px-3 text-center text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                                  {maxStock} unidades disp.
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="p-3 bg-app-surface-alt/30 border-t border-app-border flex justify-end">
                      <Button
                        size="sm"
                        variant="primary"
                        icon={faPlus}
                        onClick={handleAddSelectedToCart}
                        type="button"
                        className="shadow-sm"
                      >
                        Agregar tallas seleccionadas ({selectedCount}) a la venta
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Tabla Definitiva de Artículos de la Venta */}
        <div className="rounded-2xl border border-app-border bg-app-surface overflow-hidden shadow-xs">
          <div className="p-4 border-b border-app-border/70 bg-app-surface-alt/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:bg-brand-sky/15 dark:text-brand-sky text-xs">
                <FontAwesomeIcon icon={faCashRegister} />
              </span>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-text">
                  Artículos de la Venta ({cartItems.length})
                </h4>
                <p className="text-[11px] text-app-muted">
                  Detalle de referencias agregadas a la factura actual
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-app-border/70 text-app-muted uppercase font-bold text-[10px] tracking-wider bg-app-surface-alt">
                  <th className="py-2.5 px-4 w-12 text-center">#</th>
                  <th className="py-2.5 px-4 min-w-60">Producto & Referencia</th>
                  <th className="py-2.5 px-4 text-center min-w-28">Color</th>
                  <th className="py-2.5 px-4 text-center min-w-24">Talla</th>
                  <th className="py-2.5 px-4 text-center w-24">Cantidad</th>
                  <th className="py-2.5 px-4 text-right min-w-32">Precio Unitario</th>
                  <th className="py-2.5 px-4 text-right min-w-32">Subtotal</th>
                  <th className="py-2.5 px-4 text-center w-16">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-app-border/60">
                {cartItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-app-muted">
                      Aún no has agregado productos a esta venta.
                    </td>
                  </tr>
                ) : (
                  cartItems.map((item, idx) => {
                    const v = variantMetadataMap.get(item.variantId);
                    const itemSubtotal = item.quantity * item.unitPrice;

                    return (
                      <tr
                        key={item.variantId}
                        className="hover:bg-app-surface-alt/30 transition-colors"
                      >
                        <td className="py-3 px-4 text-center font-mono text-app-muted">
                          {idx + 1}
                        </td>

                        {/* Imagen + Nombre de Producto */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {v?.imageUrl ? (
                              <img
                                src={v.imageUrl}
                                alt={v.productName}
                                className="size-10 rounded-xl object-cover border border-app-border shadow-2xs shrink-0 bg-app-surface-alt"
                              />
                            ) : (
                              <div className="size-10 rounded-xl border border-dashed border-app-border bg-app-surface-alt/60 flex items-center justify-center text-app-muted shrink-0">
                                <FontAwesomeIcon icon={faImage} className="text-xs" />
                              </div>
                            )}

                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-xs text-app-text truncate">
                                {v?.productName || `Variante #${item.variantId}`}
                              </span>
                              <div className="flex items-center gap-2 mt-0.5">
                                {v?.sku && (
                                  <span className="font-mono text-[10px] text-app-muted">
                                    SKU: {v.sku}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-brand-royal dark:text-brand-sky">
                                  <FontAwesomeIcon icon={faTag} className="text-[9px]" />
                                  Var #{item.variantId}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Color */}
                        <td className="py-3 px-4 text-center">
                          {v?.colorName ? (
                            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-app-surface-alt border border-app-border/70 text-[11px] font-medium text-app-text">
                              {v.colorHex && (
                                <span
                                  className="size-3 rounded-full border border-black/10 shrink-0 shadow-2xs"
                                  style={{ backgroundColor: v.colorHex }}
                                />
                              )}
                              <span>{v.colorName}</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-app-muted flex items-center justify-center gap-1">
                              <FontAwesomeIcon icon={faPalette} className="text-[10px]" />
                              N/A
                            </span>
                          )}
                        </td>

                        {/* Talla */}
                        <td className="py-3 px-4 text-center">
                          {v?.sizeNumber ? (
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-app-text px-2 py-0.5 rounded-md bg-app-surface-alt border border-app-border">
                              <FontAwesomeIcon
                                icon={faRulerCombined}
                                className="text-[10px] text-app-muted"
                              />
                              {v.sizeNumber}
                            </span>
                          ) : (
                            <span className="text-[11px] text-app-muted">N/A</span>
                          )}
                        </td>

                        {/* Cantidad */}
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center rounded-full bg-brand-royal/10 px-2.5 py-0.5 text-xs font-bold text-brand-royal dark:bg-brand-sky/20 dark:text-brand-sky">
                            {item.quantity}
                          </span>
                        </td>

                        {/* Precio Unitario */}
                        <td className="py-3 px-4 text-right font-medium text-app-text">
                          {formatCurrency(item.unitPrice)}
                        </td>

                        {/* Subtotal */}
                        <td className="py-3 px-4 text-right font-bold text-brand-royal dark:text-brand-sky">
                          {formatCurrency(itemSubtotal)}
                        </td>

                        {/* Quitar */}
                        <td className="py-3 px-4 text-center">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            icon={faTrashCan}
                            onClick={() => handleRemoveItem(item.variantId)}
                            title="Quitar artículo"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sección de Pago / Abono en Caja */}
        <div className="rounded-2xl border border-app-border bg-app-surface overflow-hidden shadow-xs">
          <div className="p-4 border-b border-app-border/70 flex items-center justify-between bg-app-surface-alt/20">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 text-xs">
                <FontAwesomeIcon icon={faMoneyBillWave} />
              </span>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-text">
                  {isCredit ? "Abono Inicial en Caja (Opcional)" : "Recaudo en Caja *"}
                </h4>
                <p className="text-[11px] text-app-muted">
                  {isCredit
                    ? "Puedes registrar un abono inicial o dejar el saldo completo a crédito"
                    : "Ingreso inmediato del valor total de la factura"}
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Caja Destino"
                value={cashRegisterId}
                onChange={(e) => setCashRegisterId(e.target.value)}
                options={
                  cashRegisters.length > 0
                    ? cashRegisters.map((cr) => ({
                        value: String(cr.id),
                        label: cr.name,
                      }))
                    : [{ value: "", label: "Sin cajas activas" }]
                }
              />

              <Select
                label="Método de Pago"
                value={paymentMethodId}
                onChange={(e) => setPaymentMethodId(e.target.value)}
                options={
                  paymentMethods.length > 0
                    ? paymentMethods.map((pm) => ({
                        value: String(pm.id),
                        label: pm.method,
                      }))
                    : [{ value: "", label: "Sin métodos" }]
                }
              />

              <Input
                type="number"
                label={isCredit ? "Monto Abono ($)" : "Monto Recibido ($)"}
                min={0}
                max={totals.total || undefined}
                value={initialAmount}
                onChange={(e) => setInitialAmount(e.target.value)}
                disabled={!isCredit}
              />
            </div>

            <Input
              label="Observaciones del Pago (Opcional)"
              placeholder="Ej. Pago en efectivo o transferencia Nequi"
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default SaleFormModal;