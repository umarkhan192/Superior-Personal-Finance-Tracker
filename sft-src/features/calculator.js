function updateCalculatorLabels() {
    const type = value("calculatorType");

    const label = document.querySelector(
        'label[for="calcPrincipal"]'
    );

    const rateLabel = document.querySelector(
        'label[for="calcRate"]'
    );

    if (label) {
        label.textContent =
            type === "savings"
                ? "Monthly contribution (PKR)"
                : type === "loan"
                    ? "Loan amount (PKR)"
                    : "Initial investment (PKR)";
    }

    if (rateLabel) {
        rateLabel.textContent =
            type === "loan"
                ? "Annual loan interest (%)"
                : "Assumed annual return (%)";
    }

    text("calculatorResult", "");
}

on("calculatorType", "change", updateCalculatorLabels);

const savingsOption = $("calculatorType")
    ?.querySelector('option[value="savings"]');

if (savingsOption) {
    savingsOption.textContent = "Monthly savings projection";
}

updateCalculatorLabels();
