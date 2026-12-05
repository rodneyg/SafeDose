import * as React from "react"
import { act, create, ReactTestRenderer } from "react-test-renderer"

import { Button, buttonVariants } from "./button"

describe("buttonVariants", () => {
  it("uses the default variant and size", () => {
    const classes = buttonVariants()

    expect(classes).toContain("bg-primary")
    expect(classes).toContain("text-primary-foreground")
    expect(classes).toContain("h-10")
    expect(classes).toContain("px-4")
  })

  it.each([
    ["destructive", "bg-destructive"],
    ["outline", "border-input"],
    ["secondary", "bg-secondary"],
    ["ghost", "hover:bg-accent"],
    ["link", "hover:underline"],
  ] as const)("adds the %s variant classes", (variant, expectedClass) => {
    expect(buttonVariants({ variant })).toContain(expectedClass)
  })

  it.each([
    ["sm", "h-9"],
    ["lg", "h-11"],
    ["icon", "w-10"],
  ] as const)("adds the %s size classes", (size, expectedClass) => {
    expect(buttonVariants({ size })).toContain(expectedClass)
  })

  it("appends custom classes", () => {
    expect(buttonVariants({ className: "custom-class" })).toContain("custom-class")
  })
})

describe("Button", () => {
  let tree: ReactTestRenderer | undefined

  afterEach(() => {
    if (tree) act(() => tree?.unmount())
    tree = undefined
  })

  it("renders a button and forwards props and its ref", () => {
    const onClick = jest.fn()
    const ref = React.createRef<HTMLButtonElement>()

    act(() => {
      tree = create(
        <Button ref={ref} type="submit" disabled onClick={onClick} className="extra" />,
        { createNodeMock: element => ({ type: element.type }) },
      )
    })

    const button = tree!.root.findByType("button")
    expect(button.props).toEqual(expect.objectContaining({
      type: "submit",
      disabled: true,
      onClick,
    }))
    expect(button.props.className).toContain("bg-primary")
    expect(button.props.className).toContain("extra")
    expect(ref.current).toEqual({ type: "button" })
  })

  it("uses its child as the rendered element when asChild is true", () => {
    act(() => {
      tree = create(
        <Button asChild variant="link" size="sm" aria-label="SafeDose help">
          <a href="/help" className="child-class">Help</a>
        </Button>,
      )
    })

    expect(tree!.root.findAllByType("button")).toHaveLength(0)
    const link = tree!.root.findByType("a")
    expect(link.props.href).toBe("/help")
    expect(link.props["aria-label"]).toBe("SafeDose help")
    expect(link.props.className).toContain("child-class")
    expect(link.props.className).toContain("text-primary")
    expect(link.props.className).toContain("h-9")
  })
})
