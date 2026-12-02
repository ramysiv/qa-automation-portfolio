@bdd @checkout
Feature: Cart and checkout
  As a signed-in shopper
  I want to add products to my cart and complete checkout
  So that I can receive my order with a correct total

  Background:
    Given I am signed in as a standard user

  @smoke
  Scenario: Purchasing two products end to end
    When I add the following products to the cart:
      | product              |
      | Sauce Labs Backpack  |
      | Sauce Labs Onesie    |
    And I open the cart
    Then the cart should contain "Sauce Labs Backpack, Sauce Labs Onesie"
    When I start checkout with my shipping details
    Then the item total should equal the sum of the product prices
    And the order total should equal the item total plus tax
    When I finish the order
    Then I should see the order confirmation

  Scenario Outline: Cart badge counts the products added
    When I add "<count>" products to the cart
    Then the cart badge should show "<count>"

    Examples:
      | count |
      | 1     |
      | 2     |
      | 3     |

  Scenario Outline: Checkout form validates required shipping details
    Given I have "Sauce Labs Bike Light" in my cart
    When I start checkout with first name "<first>", last name "<last>" and postal code "<postal>"
    Then I should see the checkout error "<error>"

    Examples:
      | first | last    | postal    | error                    |
      |       | Bezerra | 60000-000 | First Name is required   |
      | Ramy  |         | 60000-000 | Last Name is required    |
      | Ramy  | Bezerra |           | Postal Code is required  |

  Scenario: A removed product no longer counts towards the cart
    Given I have "Sauce Labs Backpack" in my cart
    When I remove "Sauce Labs Backpack" from the cart
    Then the cart badge should be empty
