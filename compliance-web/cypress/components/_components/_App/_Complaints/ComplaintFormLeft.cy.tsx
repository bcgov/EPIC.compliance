/// <reference types="cypress" />
import { mount } from "cypress/react";
import ComplaintFormLeft from "@/components/App/Complaints/ComplaintFormLeft"; // Adjust the path accordingly
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FormProvider, useForm } from "react-hook-form";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs"; // Adjust to your date adapter

const mockStaffUsers = [
  { id: 1, name: "John Doe", is_active: true },
  { id: 2, name: "Jane Smith", is_active: true },
];

describe("ComplaintFormLeft Component", () => {
  const setup = () => {
    const queryClient = new QueryClient();

    // Create a wrapper component to provide react-hook-form and LocalizationProvider context
    const Wrapper = ({ children }: { children: React.ReactNode }) => {
      const methods = useForm({
        defaultValues: {
          project: null,
          concernDescription: "",
          locationDescription: "",
          primaryOfficer: null,
          dateReceived: null,
          initialResponseDate: null,
          finalResponseDate: null,
        },
      });

      return (
        <QueryClientProvider client={queryClient}>
          <FormProvider {...methods}>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              {children}
            </LocalizationProvider>
          </FormProvider>
        </QueryClientProvider>
      );
    };

    mount(
      <Wrapper>
        <ComplaintFormLeft staffUsersList={mockStaffUsers} />
      </Wrapper>
    );
  };

  beforeEach(() => {
    setup();
  });

  it("renders the form with all fields", () => {
    // Verify that all labels exist
    cy.contains("Concern Description").should("exist");
    cy.contains("Location Description").should("exist");
    cy.contains("Primary").should("exist");
    cy.contains("Date Received").should("exist");
    cy.contains("Initial Response").should("exist");
    cy.contains("Final Response").should("exist");
  });

  it("does not mark the response dates as required", () => {
    cy.contains("label", "Initial Response").should("have.css", "font-weight", "400");
    cy.contains("label", "Final Response").should("have.css", "font-weight", "400");
  });

  it("allows entering a concern description", () => {
    cy.get('textarea[name="concernDescription"]').type("Water pollution observed");
    cy.get('textarea[name="concernDescription"]').should("have.value", "Water pollution observed");
  });

  it("allows entering a location description", () => {
    cy.get('textarea[name="locationDescription"]').type("Near the river bank");
    cy.get('textarea[name="locationDescription"]').should("have.value", "Near the river bank");
  });

  it("allows selecting a primary officer", () => {
    cy.get('input[name="primaryOfficer"]').click();
    cy.get("li").contains("John Doe").click();
    cy.get('input[name="primaryOfficer"]').should("have.value", "John Doe");
  });

  it("allows selecting a date received", () => {
    cy.get('button[aria-label="Choose date"]').first().click();
    cy.get(".MuiPickersDay-root").contains("15").click();
    cy.get('input[name="dateReceived"]').should("contain.value", "15");
  });

  it("allows selecting initial and final response dates", () => {
    cy.get('input[name="initialResponseDate"]').parent().find("button").click();
    cy.get(".MuiPickersDay-root").contains("16").click();
    cy.get('input[name="initialResponseDate"]').should("contain.value", "16");
    // Let the first picker's popper finish closing: while it fades out its
    // calendar is still in the DOM, so the day query below can match it and
    // set the initial response date instead of the final one
    cy.get(".MuiPickersPopper-root").should("not.exist");

    cy.get('input[name="finalResponseDate"]').parent().find("button").click();
    cy.get(".MuiPickersDay-root").contains("20").click();
    cy.get('input[name="finalResponseDate"]').should("contain.value", "20");
  });
});
