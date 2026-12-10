-- Add an optional mobile phone number to each family person.
-- Store as TEXT to preserve leading zeroes and international prefixes.
ALTER TABLE persons ADD COLUMN phone_number TEXT;
