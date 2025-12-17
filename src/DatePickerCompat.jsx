import React from "react";
import dayjs from "dayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";

// A lightweight compatibility wrapper to mimic react-datepicker props where possible
// Props supported: selected, onChange, minDate, maxDate, dateFormat, placeholderText, required, className
export default function DatePickerCompat({
  selected,
  onChange,
  minDate,
  maxDate,
  dateFormat,
  placeholderText,
  required,
  className
}) {
  const value = selected ? dayjs(selected) : null;
  const min = minDate ? dayjs(minDate) : undefined;
  const max = maxDate ? dayjs(maxDate) : undefined;

  // Map react-datepicker's onChange(Date | null) to MUI's onChange(Dayjs | null)
  const handleChange = (newValue) => {
    onChange && onChange(newValue ? newValue.toDate() : null);
  };

  // Translate common date-fns tokens to dayjs tokens
  const mapFormat = (fmt) => {
    if (!fmt) return undefined;
    return fmt
      .replace(/yyyy/g, "YYYY")
      .replace(/dd/g, "DD");
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DatePicker
        className={className}
        value={value}
        onChange={handleChange}
        minDate={min}
        maxDate={max}
        format={mapFormat(dateFormat)}
        views={["year", "month", "day"]}
        slotProps={{
          textField: {
            placeholder: placeholderText,
            required: required
          }
        }}
      />
    </LocalizationProvider>
  );
}


