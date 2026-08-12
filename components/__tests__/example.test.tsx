import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

function ExampleButton({ label }: { label: string }) {
  return <button>{label}</button>;
}

describe('ExampleButton Component', () => {
  it('renders the correct label', () => {
    render(<ExampleButton label="Click Me" />);
    expect(screen.getByText('Click Me')).toBeInTheDocument();
  });
});
