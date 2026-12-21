import DrawerActionBarBottom from "@/components/Shared/Drawer/DrawerActionBarBottom";
import DrawerTitleBar from "@/components/Shared/Drawer/DrawerTitleBar";
import {
  InspectionOrder,
  InspectionOrderAPIData,
} from "@/models/InspectionOrder";
import { Inspection } from "@/models/Inspection";
import { useMenuStore } from "@/store/menuStore";
import { yupResolver } from "@hookform/resolvers/yup";
import { Box, Button, Stack } from "@mui/material";
import { useCallback, useMemo, useRef } from "react";
import { FormProvider, useForm } from "react-hook-form";
import * as yup from "yup";
import {
  useDeleteInspectionOrder,
  useResetOrderTemplate,
  useUpdateInspectionOrder,
} from "@/hooks/useInspectionOrders";
import { StaffUser } from "@/models/Staff";
import dayjs, { Dayjs } from "dayjs";
import { EnforcementSection } from "@/models/EnforcementSection";
import ControlledLexicalEditor from "@/components/Shared/Controlled/ControlledLexicalEditor";
import ControlledAutoComplete from "@/components/Shared/Controlled/ControlledAutoComplete";
import ControlledDateField from "@/components/Shared/Controlled/ControlledDateField";
import { useEnforcementSectionsData } from "@/hooks/useEnforcementSections";
import { BCDesignTokens } from "epic.theme";
import EnforcementDownloadDocxButton from "@/components/App/Inspections/Profile/Enforcements/EnforcementDownloadDocxButton";
import {
  EnforcementActionEnum,
  InspectionStatusEnum,
  OrderProgressEnum,
  OrderStatusEnum,
} from "@/utils/constants";
import { getOrderDocumentName } from "@/components/App/Inspections/Profile/Enforcements/EnforcementUtils";
import OrderApprovalButtons from "@/components/App/Inspections/Profile/Enforcements/Orders/OrderApprovalButtons";
import EnforcementStatusFlag from "@/components/App/Inspections/Profile/Enforcements/EnforcementStatusFlag";
import { RestartAltRounded } from "@mui/icons-material";
import { useModal } from "@/store/modalStore";
import ConfirmationModal from "@/components/Shared/Popups/ConfirmationModal";
import { useQueryClient } from "@tanstack/react-query";

interface OrderDrawerProps {
  onSubmit: (message: string, isCloseDrawer?: boolean) => void;
  inspection: Inspection;
  enforcementOrder: InspectionOrder;
  staffUsersList: StaffUser[];
  openEnforcementOrderDrawer?: (order: InspectionOrder) => void;
}

const enforcementSchema = yup.object().shape({
  whereAs: yup
    .object({
      html: yup.string(),
      text: yup.string(),
    })
    .nullable(),
  nowTherefore: yup
    .object({
      html: yup.string(),
      text: yup.string(),
    })
    .nullable(),
  issuingOfficer: yup
    .object<StaffUser>()
    .nullable()
    .required("Issuing Officer is required"),
  section: yup.object<EnforcementSection>().required("Section is required"),
  intendedIssuanceDate: yup.mixed<Dayjs>().nullable().typeError("Invalid date"),
  responseDueDate: yup.mixed<Dayjs>().nullable().typeError("Invalid date"),
});

type EnforcementFormType = yup.InferType<typeof enforcementSchema>;

const initFormData = {
  whereAs: { html: "", text: "" },
  nowTherefore: { html: "", text: "" },
  issuingOfficer: {} as StaffUser,
  section: {} as EnforcementSection,
  intendedIssuanceDate: undefined,
  responseDueDate: undefined,
};

const OrderDrawer: React.FC<OrderDrawerProps> = ({
  onSubmit,
  inspection,
  enforcementOrder,
  staffUsersList,
  openEnforcementOrderDrawer,
}) => {
  const queryClient = useQueryClient();
  const { setOpen: setModalOpen, setClose: setModalClose } = useModal();
  const { appHeaderHeight } = useMenuStore();
  const { data: enforcementSections } = useEnforcementSectionsData();

  const isDrafting = useMemo(
    () => enforcementOrder.order_progress?.id === OrderProgressEnum.DRAFTING,
    [enforcementOrder.order_progress]
  );

  // An issued Draft Order (OTBH) is read-only too, except for its Response Due Date
  const CLOSED_ORDER_STATUSES: OrderStatusEnum[] = useMemo(
    () => [
      OrderStatusEnum.OPEN,
      OrderStatusEnum.CLOSED,
      OrderStatusEnum.RESCINDED,
      OrderStatusEnum.OTBH,
    ],
    []
  );
  const isOtbh = enforcementOrder.order_status?.id === OrderStatusEnum.OTBH;
  // The API refuses any change once the inspection is Closed or Canceled
  const isInspectionLocked = [
    InspectionStatusEnum.CLOSED,
    InspectionStatusEnum.CANCELED,
  ].includes(inspection.inspection_status as InspectionStatusEnum);
  const documentName = getOrderDocumentName(enforcementOrder.is_draft);
  const requirementIds = useMemo(
    () =>
      enforcementOrder.order_requirement_maps?.map(
        (map) => map.inspection_requirement_id
      ) || [],
    [enforcementOrder.order_requirement_maps]
  );

  const isOrderClosed = useMemo(() => {
    const statusId = enforcementOrder.order_status?.id as
      | OrderStatusEnum
      | undefined;
    return statusId !== undefined && CLOSED_ORDER_STATUSES.includes(statusId);
  }, [enforcementOrder.order_status?.id, CLOSED_ORDER_STATUSES]);
  const formatFormData = useCallback((data: InspectionOrder) => {
    return {
      whereAs: {
        html: data.where_as,
        text: data.where_as,
      },
      nowTherefore: {
        html: data.now_therefore,
        text: data.now_therefore,
      },
      issuingOfficer: data.issuing_officer as StaffUser,
      section: data.section as EnforcementSection,
      // Once a Draft Order is issued, the Issuance Date shows the actual issue date
      intendedIssuanceDate:
        data.order_status?.id === OrderStatusEnum.OTBH && data.date_issued
          ? dayjs(data.date_issued)
          : data.intended_issuance_date
            ? dayjs(data.intended_issuance_date)
            : undefined,
      // null, not undefined: reset() with undefined falls back to the first-loaded date
      responseDueDate: data.response_due_date
        ? dayjs(data.response_due_date)
        : null,
    };
  }, []);

  const defaultValues = useMemo<EnforcementFormType>(() => {
    if (enforcementOrder) {
      return formatFormData(enforcementOrder);
    }
    return initFormData;
  }, [enforcementOrder, formatFormData]);

  const methods = useForm<EnforcementFormType>({
    resolver: yupResolver(enforcementSchema),
    mode: "onBlur",
    defaultValues,
  });

  const { handleSubmit, reset, getValues } = methods;

  const onSuccess = useCallback(
    (data: InspectionOrder) => {
      onSubmit("Changes saved successfully!");
      reset(formatFormData(data));
      const updateFn = (oldData: InspectionOrder[] | undefined) => {
        if (!oldData) return oldData;
        return oldData.map((order) => (order.id === data.id ? data : order));
      };
      queryClient.setQueryData(["inspection-orders", inspection.id], updateFn);
      queryClient.setQueryData(
        ["inspection-orders-projectwise", inspection.case_file_id],
        updateFn
      );
    },
    [onSubmit, reset, formatFormData, queryClient, inspection]
  );

  const {
    mutate: updateInspectionOrder,
    isPending: isUpdateInspectionOrderPending,
  } = useUpdateInspectionOrder(onSuccess);

  const onSubmitHandler = useCallback(
    (formData: EnforcementFormType) => {
      if (enforcementOrder) {
        const orderData: InspectionOrderAPIData = {
          inspection_id: inspection.id,
          inspection_requirement_ids: requirementIds,
          where_as: formData.whereAs?.html || undefined,
          now_therefore: formData.nowTherefore?.html || undefined,
          issuing_officer_id: (formData.issuingOfficer as StaffUser).id,
          section_id: (formData.section as EnforcementSection).id,
          intended_issuance_date:
            formData.intendedIssuanceDate?.toISOString() || undefined,
        };

        updateInspectionOrder({
          inspectionOrderId: enforcementOrder.id || 0,
          inspectionOrder: orderData,
        });
      }
    },
    [enforcementOrder, inspection.id, requirementIds, updateInspectionOrder]
  );

  // On an issued Draft Order the Response Due Date saves as soon as it is picked from
  // the calendar, or typed and the field left; the API saves only this field in OTBH
  const savedResponseDueDate = useRef<string | null>(
    enforcementOrder.response_due_date ?? null
  );
  const saveResponseDueDate = useCallback(() => {
    const date = getValues("responseDueDate") as Dayjs | null | undefined;
    if (date && !date.isValid()) return; // still being typed
    const saved = savedResponseDueDate.current;
    if (date ? saved && date.isSame(dayjs(saved)) : !saved) return; // unchanged
    const responseDueDate = date ? date.toISOString() : null;
    // Recorded before the request, so the blur that follows a calendar pick saves nothing more
    savedResponseDueDate.current = responseDueDate;
    updateInspectionOrder(
      {
        inspectionOrderId: enforcementOrder.id || 0,
        inspectionOrder: {
          inspection_id: inspection.id,
          inspection_requirement_ids: requirementIds,
          response_due_date: responseDueDate,
        },
      },
      { onError: () => (savedResponseDueDate.current = saved) }
    );
  }, [enforcementOrder.id, inspection.id, requirementIds, updateInspectionOrder, getValues]);

  const onDeleteSuccess = useCallback(() => {
    onSubmit(`${documentName} deleted successfully!`, true);
    reset();
  }, [onSubmit, reset, documentName]);

  const { mutate: deleteInspectionOrder } =
    useDeleteInspectionOrder(onDeleteSuccess);

  const onDeleteOrder = useCallback(() => {
    deleteInspectionOrder({
      inspectionOrderId: enforcementOrder.id || 0,
    });
  }, [deleteInspectionOrder, enforcementOrder.id]);

  const { mutate: resetOrderTemplate } = useResetOrderTemplate(onSuccess);

  const onResetTemplate = useCallback(() => {
    setModalOpen({
      content: (
        <ConfirmationModal
          title="Reset Template"
          description="This will reset the template to its default version. All your changes will be permanently removed and cannot be undone. Do you want to proceed?"
          confirmButtonText="Yes, Reset"
          cancelButtonText="No, Keep Changes"
          onConfirm={() => {
            resetOrderTemplate({
              inspectionOrderId: enforcementOrder.id || 0,
              fieldNames: ["where_as", "now_therefore"],
            });
            setModalClose();
          }}
        />
      ),
    });
  }, [resetOrderTemplate, enforcementOrder.id, setModalOpen, setModalClose]);

  return (
    <FormProvider {...methods}>
      <form onSubmit={handleSubmit(onSubmitHandler)}>
        <DrawerTitleBar
          title={enforcementOrder.order_number || `Edit ${documentName}`}
          isFormDirtyCheck
          statusFlag={
            <EnforcementStatusFlag
              enforcementActionType={EnforcementActionEnum.ORDER}
              order={enforcementOrder}
            />
          }
        />
        <Box
          sx={{
            backgroundColor: BCDesignTokens.surfaceColorBackgroundLightGray,
            padding: "0.75rem 2rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 1,
          }}
        >
          <Button
            variant="text"
            size="small"
            onClick={onResetTemplate}
            startIcon={<RestartAltRounded />}
            disabled={!isDrafting}
          >
            Reset Template
          </Button>
          <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>

            <OrderApprovalButtons
              inspectionOrder={enforcementOrder}
              inspection={inspection}
              caseFileId={inspection.case_file_id ?? 0}
              openEnforcementOrderDrawer={openEnforcementOrderDrawer}
            />

            <EnforcementDownloadDocxButton
              enforcementId={enforcementOrder.id || 0}
              fileNumber={enforcementOrder.order_number || ""}
              enforcementType={EnforcementActionEnum.ORDER}
            />
          </Box>
        </Box>
        <Stack
          /** 64px (DrawerTitleBar height) + 65px (DrawerActionBar height) + 64px (DrawerActionBarTop preview height) */
          height={`calc(100vh - ${appHeaderHeight + 193 - (isOrderClosed ? 65 : 0)}px)`}
          direction={"row"}
        >
          <Box
            sx={{
              background: BCDesignTokens.surfaceColorBackgroundLightGray,
              padding: "0.5rem 1rem 1rem 2rem",
              width: "718px",
              overflow: "auto",
              boxSizing: "border-box",
            }}
          >
            <ControlledLexicalEditor
              label="WHEREAS & DEFINITIONS"
              name="whereAs"
              isAdvanced={true}
              height={`calc(100vh - ${appHeaderHeight + 235}px)`}
              disabled={isOrderClosed}
            />
          </Box>
          <Box
            sx={{
              padding: "1.5rem 2rem 1rem 1rem",
              width: "510px",
              overflow: "auto",
              boxSizing: "border-box",
            }}
          >
            <ControlledAutoComplete
              name="issuingOfficer"
              label="Issuing Officer Name"
              options={staffUsersList}
              getOptionLabel={(option) => option.name}
              getOptionKey={(option) => option.id}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              fullWidth
              isSortOptions
              isRequired={true}
              disabled={isOrderClosed}
            />
            <Stack direction={"row"} gap={2}>
              <ControlledAutoComplete
                name="section"
                label="Section"
                options={enforcementSections || []}
                getOptionLabel={(option) => option.name}
                getOptionKey={(option) => option.id}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                fullWidth
                isRequired={true}
                disabled={isOrderClosed}
              />
              <ControlledDateField
                className="cy-intended-issuance-date"
                name="intendedIssuanceDate"
                label="Intended Issuance Date"
                sx={{ width: "100%" }}
                disabled={isOrderClosed}
              />
            </Stack>
            {isOtbh && (
              <Box
                onBlur={(event) => {
                  // The calendar popup is portaled but its blurs still bubble here through
                  // React; only a blur from the field itself means a typed date is done
                  if (event.currentTarget.contains(event.target)) saveResponseDueDate();
                }}
              >
                <ControlledDateField
                  name="responseDueDate"
                  label="Response Due Date"
                  sx={{ width: "100%", mb: 2 }}
                  onAccept={saveResponseDueDate}
                  disabled={isInspectionLocked}
                />
              </Box>
            )}
            <ControlledLexicalEditor
              label="NOW THEREFORE"
              name="nowTherefore"
              isAdvanced={true}
              height={`calc(100vh - ${appHeaderHeight + 428}px)`}
              disabled={isOrderClosed}
            />
          </Box>
        </Stack>
        <DrawerActionBarBottom
          isShowActionBar={!!enforcementOrder && !isOrderClosed}
          onDeleteAction={onDeleteOrder}
          onDeleteTitle={`Delete ${documentName}`}
          onDeleteDescription={`You are about to delete ${documentName} ${enforcementOrder.order_number}. Are you sure?`}
          isLoading={isUpdateInspectionOrderPending}
        />
      </form>
    </FormProvider>
  );
};

export default OrderDrawer;
