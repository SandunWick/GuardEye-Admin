import React from "react";
import FormControl from "@mui/material/FormControl";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";

// A compatibility wrapper that accepts native <select> props and <option> children
export default function SelectCompat({
  name,
  value,
  onChange,
  disabled,
  required,
  className,
  children,
  id,
  label,
  multiple
}) {
  const mappedChildren = React.Children.map(children, (child) => {
    if (!React.isValidElement(child)) return null;
    if (typeof child.type === "string" && child.type.toLowerCase() === "option") {
      const { value: optionValue, children: optionLabel, disabled: optionDisabled } = child.props;
      return (
        <MenuItem key={String(optionValue ?? optionLabel)} value={optionValue} disabled={optionDisabled}>
          {optionLabel}
        </MenuItem>
      );
    }
    return child;
  });

  return (
    <FormControl className={className} fullWidth required={required} disabled={disabled}>
      <Select
        id={id}
        label={label}
        name={name}
        value={value}
        onChange={onChange}
        multiple={multiple}
      >
        {mappedChildren}
      </Select>
    </FormControl>
  );
}


