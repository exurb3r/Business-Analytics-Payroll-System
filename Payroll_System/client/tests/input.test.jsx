import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Input } from '../src/components/ui/Input/Input.jsx';

describe('Input', () => {
  it('associates the label and hint', () => {
    render(<Input label="Email" hint="Use your work email." />);
    const input = screen.getByLabelText('Email');

    expect(input).toHaveAttribute('aria-describedby');
    expect(screen.getByText('Use your work email.')).toBeInTheDocument();
  });

  it('marks invalid fields and announces the error', () => {
    render(<Input label="Email" error="Email is required." />);
    const input = screen.getByLabelText('Email');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Email is required.');
    expect(input.getAttribute('aria-describedby')).toContain(
      screen.getByRole('alert').id
    );
  });
});
